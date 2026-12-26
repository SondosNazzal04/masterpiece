<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentGitHubIssueTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = 'https://api.github.com/repos/example/study-planner/issues';

    private const TOKEN = 'github_pat_local_test';

    public function test_lead_connects_a_repository_and_manual_tasks_display_the_issue_link(): void
    {
        [$project, $lead, $member] = $this->team();
        $path = "/api/projects/{$project->id}";
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::response(['number' => 21], 201)]);

        Sanctum::actingAs($member);
        $this->putJson("$path/github-issues", $this->connection())->assertForbidden();

        Sanctum::actingAs($lead);
        $this->putJson("$path/github-issues", [...$this->connection(), 'github_token' => 'saved-login-password'])
            ->assertUnprocessable()->assertJsonValidationErrors('github_token');
        $this->putJson("$path/github-issues", $this->connection())->assertOk()
            ->assertJsonPath('github_issues_configured', true)->assertJsonMissingPath('project.github_issue_token');
        $this->assertNotSame(self::TOKEN, DB::table('projects')->where('id', $project->id)->value('github_issue_token'));

        $taskId = $this->postJson("$path/tasks", [
            'title' => 'Build the calendar', 'description' => 'Show weekly study sessions.',
            'assignee_id' => $member->id,
        ])->assertCreated()->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/21')
            ->assertJsonMissingPath('task.github_issue_key')->json('task.id');
        Http::assertSent(fn (Request $request) => $request->url() === self::ENDPOINT
            && $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Bearer '.self::TOKEN)
            && $request['title'] === 'Build the calendar'
            && str_contains($request['body'], "Show weekly study sessions.\n\n<!-- teamflow-task:"));
        $this->postJson("$path/tasks/$taskId/github-issue")->assertOk();
        Http::assertSentCount(1);

        Sanctum::actingAs($member);
        $this->getJson("$path/tasks")->assertOk()
            ->assertJsonPath('tasks.0.github_issue_url', 'https://github.com/example/study-planner/issues/21');
        $this->postJson("$path/tasks/$taskId/github-issue")->assertForbidden();
    }

    public function test_ai_approval_creates_an_issue_once_and_decline_skips_it(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        $this->putJson("$path/github-issues", $this->connection())->assertOk();
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::response(['number' => 22], 201)]);

        $draft = $project->taskSuggestions()->create(['title' => 'Plan sessions', 'description' => 'Design the scheduling form.']);
        $discard = $project->taskSuggestions()->create(['title' => 'Another draft', 'description' => 'Skip this one.']);
        $decision = ['decision' => 'approve', 'assignee_id' => $member->id];
        $url = "$path/task-suggestions/{$draft->id}";
        $this->patchJson($url, $decision)->assertOk()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/22');
        $this->patchJson($url, $decision)->assertOk()->assertJsonPath('task.title', 'Plan sessions');
        $this->patchJson("$path/task-suggestions/{$discard->id}", ['decision' => 'decline'])->assertOk();
        Http::assertSentCount(1);
        $this->assertDatabaseCount('tasks', 1);
    }

    public function test_unconfigured_or_rejected_issue_preserves_task_and_can_be_retried(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::sequence()->push([], 403)->push(['number' => 23], 201)]);

        $id = $this->postJson("$path/tasks", ['title' => 'Build UI', 'assignee_id' => $member->id])
            ->assertCreated()->assertJsonPath('task.github_issue_url', null)
            ->assertJsonPath('task.github_issue_error', 'Set up GitHub Issues for this repository in Projects, then retry.')
            ->json('task.id');
        Http::assertNothingSent();
        $this->putJson("$path/github-issues", $this->connection())->assertOk();
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()->assertJsonPath('task.github_issue_url', null);
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/23')
            ->assertJsonPath('task.github_issue_error', null);
        $this->assertDatabaseCount('tasks', 1);
    }

    public function test_retry_after_uncertain_result_recovers_issue_without_reposting(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        $this->putJson("$path/github-issues", $this->connection())->assertOk();
        Http::preventStrayRequests();
        $postedBody = null;
        $lookups = 0;
        Http::fake(function (Request $request) use (&$postedBody, &$lookups) {
            if ($request->method() === 'POST') {
                $postedBody = $request['body'];

                return Http::response([], 502);
            }

            return Http::response(++$lookups === 1 ? [] : [['number' => 24, 'body' => $postedBody]]);
        });

        $id = $this->postJson("$path/tasks", ['title' => 'Build UI', 'assignee_id' => $member->id])
            ->assertCreated()->assertJsonPath('task.github_issue_url', null)->json('task.id');
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()->assertJsonPath('task.github_issue_url', null);
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/24');
        $this->assertCount(1, Http::recorded(fn (Request $request) => $request->method() === 'POST'));
        $this->assertSame(2, $lookups);
    }

    private function team(): array
    {
        [$lead, $member] = User::factory()->count(2)->create()->all();
        $project = Project::create([
            'name' => 'Study Planner', 'created_by' => $lead->id, 'github_url' => 'https://github.com/example/study-planner',
        ]);
        $project->members()->attach([$lead->id, $member->id]);

        return [$project, $lead, $member];
    }

    private function connection(): array
    {
        return ['github_url' => 'https://github.com/example/study-planner', 'github_token' => self::TOKEN];
    }
}
