<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentGitHubIssueTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = 'https://api.github.com/repos/example/study-planner/issues';

    private const TOKEN = 'github_pat_local_test';

    public function test_manual_task_uses_the_saved_repository_and_server_token(): void
    {
        [$project, $lead, $member] = $this->team();
        $path = "/api/projects/{$project->id}";
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::response(['number' => 21], 201)]);

        Sanctum::actingAs($lead);
        $this->configureToken($lead);
        $this->getJson($path)->assertOk()->assertJsonMissingPath('project.github_issue_token');
        $this->assertNull($project->github_issue_token);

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

    public function test_another_projects_lead_cannot_use_the_server_token(): void
    {
        [$project, $lead, $member] = $this->team();
        $this->configureToken($member);
        Sanctum::actingAs($lead);
        Http::preventStrayRequests();
        Http::fake();

        $this->postJson("/api/projects/{$project->id}/tasks", [
            'title' => 'Build the calendar', 'assignee_id' => $member->id,
        ])->assertCreated()->assertJsonPath('task.github_issue_url', null);
        Http::assertNothingSent();
    }

    public function test_previously_saved_project_token_still_works(): void
    {
        [$project, $lead] = $this->team();
        config(['services.github_issues.token' => null]);
        $project->forceFill([
            'github_issue_repository' => 'example/study-planner',
            'github_issue_token' => self::TOKEN,
        ])->save();
        Sanctum::actingAs($lead);
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::response(['number' => 25], 201)]);

        $this->postJson("/api/projects/{$project->id}/tasks", [
            'title' => 'Schedule review', 'assignee_id' => $lead->id,
        ])->assertCreated()->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/25');
        Http::assertSentCount(1);
    }

    public function test_ai_approval_creates_an_issue_once_and_decline_skips_it(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        $this->patchJson('/api/user/github-issues', ['action' => 'save', 'github_token' => self::TOKEN])->assertOk();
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

    public function test_github_setup_is_optional_and_retry_uses_the_project_leads_token(): void
    {
        [$project, $lead, $member] = $this->team();
        config(['services.github_issues.token' => null]);
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::response(['number' => 26], 201)]);
        $settings = '/api/user/github-issues';
        $path = "/api/projects/{$project->id}/tasks";

        $this->patchJson($settings, ['action' => 'skip'])->assertUnauthorized();
        Sanctum::actingAs($member);
        $this->patchJson($settings, ['action' => 'save', 'github_token' => 'github_pat_teammate_test'])->assertOk();

        Sanctum::actingAs($lead);
        $this->patchJson($settings, ['action' => 'skip'])->assertOk()
            ->assertJsonPath('github.setup_skipped', true)->assertJsonPath('github.token_saved', false);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('github.setup_skipped', true);

        $id = $this->postJson($path, ['title' => 'Schedule review', 'assignee_id' => $member->id])
            ->assertCreated()->assertJsonPath('task.github_issue_needs_setup', true)
            ->assertJsonPath('task.github_issue_url', null)->json('task.id');
        Http::assertNothingSent();

        $this->patchJson($settings, ['action' => 'save', 'github_token' => 'not-a-github-token'])
            ->assertUnprocessable()->assertJsonValidationErrors('github_token');
        $this->patchJson($settings, ['action' => 'save', 'github_token' => self::TOKEN])->assertOk()
            ->assertJsonPath('github.token_saved', true)->assertJsonMissingPath('github.github_issue_token');
        $this->assertNotSame(self::TOKEN, $lead->fresh()->getRawOriginal('github_issue_token'));
        $this->getJson('/api/user')->assertOk()->assertJsonMissingPath('user.github_issue_token');

        $this->postJson("$path/$id/github-issue")->assertOk()
            ->assertJsonPath('task.github_issue_needs_setup', false)
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/26');
        Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer '.self::TOKEN));
        Http::assertSentCount(1);

        $this->patchJson($settings, ['action' => 'remove'])->assertOk()->assertJsonPath('github.token_saved', false);
        $this->assertNull($lead->fresh()->getRawOriginal('github_issue_token'));
    }

    public function test_unconfigured_or_rejected_issue_preserves_task_and_can_be_retried(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        config(['services.github_issues.token' => null]);
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::sequence()->push([], 403)->push(['number' => 23], 201)]);

        $id = $this->postJson("$path/tasks", ['title' => 'Build UI', 'assignee_id' => $member->id])
            ->assertCreated()->assertJsonPath('task.github_issue_url', null)
            ->assertJsonPath('task.github_issue_needs_setup', true)
            ->json('task.id');
        Http::assertNothingSent();
        $this->configureToken($lead);
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()->assertJsonPath('task.github_issue_url', null);
        $this->postJson("$path/tasks/$id/github-issue")->assertOk()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/23')
            ->assertJsonPath('task.github_issue_error', null);
        $this->assertDatabaseCount('tasks', 1);
    }

    public function test_scoped_token_list_prefers_a_repository_token_and_removing_it_uses_the_owner_token(): void
    {
        [$project, $lead, $member] = $this->team();
        config(['services.github_issues.token' => null]);
        Sanctum::actingAs($lead);
        Http::preventStrayRequests();
        Http::fake([self::ENDPOINT => Http::sequence()->push(['number' => 30], 201)->push(['number' => 31], 201)]);
        $url = '/api/user/github-tokens';

        $this->postJson($url, [
            'label' => 'My repositories', 'github_owner' => 'Example', 'github_token' => 'github_pat_owner_test',
        ])->assertCreated()->assertJsonPath('token.scope', 'example')->assertJsonMissingPath('token.token');
        $specific = [
            'label' => 'Study planner', 'project_id' => $project->id, 'github_token' => 'github_pat_repo_test',
        ];
        $tokenId = $this->postJson($url, $specific)->assertCreated()
            ->assertJsonPath('token.scope', 'example/study-planner')->json('token.id');
        $this->postJson($url, $specific)->assertUnprocessable()->assertJsonValidationErrors('scope');
        $this->assertNotSame('github_pat_repo_test', $lead->githubIssueTokens()->findOrFail($tokenId)->getRawOriginal('token'));
        $this->getJson($url)->assertOk()->assertJsonCount(2, 'tokens')
            ->assertJsonMissingPath('tokens.0.token')->assertJsonPath('repositories.0.id', $project->id);

        Sanctum::actingAs($member);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'tokens')->assertJsonCount(0, 'repositories');
        $this->postJson($url, $specific)->assertUnprocessable()->assertJsonValidationErrors('project_id');
        $this->deleteJson("$url/$tokenId")->assertNotFound();

        Sanctum::actingAs($lead);
        $tasks = "/api/projects/{$project->id}/tasks";
        $this->postJson($tasks, ['title' => 'First task', 'assignee_id' => $member->id])->assertCreated()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/30');
        $this->deleteJson("$url/$tokenId")->assertOk()->assertJsonPath('github.token_saved', true);
        $this->postJson($tasks, ['title' => 'Second task', 'assignee_id' => $member->id])->assertCreated()
            ->assertJsonPath('task.github_issue_url', 'https://github.com/example/study-planner/issues/31');

        $requests = Http::recorded();
        $this->assertCount(2, $requests);
        $this->assertTrue($requests[0][0]->hasHeader('Authorization', 'Bearer github_pat_repo_test'));
        $this->assertTrue($requests[1][0]->hasHeader('Authorization', 'Bearer github_pat_owner_test'));
    }

    public function test_retry_after_uncertain_result_recovers_issue_without_reposting(): void
    {
        [$project, $lead, $member] = $this->team();
        Sanctum::actingAs($lead);
        $path = "/api/projects/{$project->id}";
        $this->configureToken($lead);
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

    private function configureToken(User $lead): void
    {
        config(['services.github_issues.token' => self::TOKEN, 'services.github_issues.lead_id' => $lead->id]);
    }
}
