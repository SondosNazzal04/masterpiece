<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentProjectsTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_project_members_can_review_github_commits(): void
    {
        [$lead, $member, $outsider] = User::factory()->count(3)->create()->all();
        $project = Project::create(['name' => 'Portfolio', 'created_by' => $lead->id]);
        $project->members()->attach([$lead->id, $member->id]);
        $url = "/api/projects/{$project->id}/github";
        $sha = str_repeat('a', 40);

        Http::preventStrayRequests();
        Http::fake([
            'https://api.github.com/repos/teamflow/portfolio/commits?*' => Http::response([
                ['sha' => $sha, 'commit' => ['message' => 'fix: update']],
            ]),
            "https://api.github.com/repos/teamflow/portfolio/commits/{$sha}" => Http::response(['files' => []]),
        ]);

        $this->getJson($url)->assertUnauthorized();
        Sanctum::actingAs($lead);
        $this->getJson($url)->assertOk()->assertJsonPath('state', 'unconfigured');
        $project->update(['github_url' => 'https://github.com/teamflow/portfolio']);

        Sanctum::actingAs($outsider);
        $this->getJson($url)->assertForbidden();
        Http::assertNothingSent();

        Sanctum::actingAs($member);
        $this->getJson($url)->assertOk()->assertJsonPath('state', 'available')
            ->assertJsonPath('commits.0.vague', true)->assertJsonPath('commits.0.conventional', true);
        Http::assertSentCount(2);
        $this->getJson("/api/admin/projects/{$project->id}/github")->assertForbidden();
    }

    public function test_creator_leads_and_invitees_join_through_their_inbox(): void
    {
        [$lead, $invitee, $otherInvitee, $outsider] = User::factory()->count(4)->create()->all();
        Sanctum::actingAs($lead);
        $this->postJson('/api/projects', ['name' => 'Portfolio', 'github_url' => 'https://example.com/repo'])
            ->assertUnprocessable()->assertJsonValidationErrors('github_url');

        $id = $this->postJson('/api/projects', [
            'name' => 'Portfolio', 'description' => 'Build a portfolio with a gallery.',
            'github_url' => 'https://github.com/teamflow/portfolio',
        ])->assertCreated()->assertJsonPath('project.created_by', $lead->id)->json('project.id');
        $url = "/api/projects/{$id}";
        $this->getJson($url)->assertOk()->assertJsonPath('members.0.id', $lead->id)
            ->assertJsonPath('project.github_url', 'https://github.com/teamflow/portfolio');

        $this->postJson("$url/invitations", ['identifier' => $invitee->email])->assertCreated();
        $this->postJson("$url/invitations", ['identifier' => $invitee->username])->assertOk();
        $this->postJson("$url/invitations", ['identifier' => $otherInvitee->username])->assertCreated();
        $this->assertDatabaseCount('project_invitations', 2);

        Sanctum::actingAs($invitee);
        $invitationId = $this->getJson('/api/project-invitations')->assertOk()
            ->assertJsonCount(1, 'invitations')->assertJsonPath('invitations.0.project.name', 'Portfolio')->json('invitations.0.id');
        $this->getJson($url)->assertForbidden();

        Sanctum::actingAs($outsider);
        $this->getJson('/api/project-invitations')->assertOk()->assertJsonCount(0, 'invitations');
        $this->patchJson("/api/project-invitations/{$invitationId}", ['decision' => 'accept'])->assertForbidden();

        Sanctum::actingAs($invitee);
        $this->patchJson("/api/project-invitations/{$invitationId}", ['decision' => 'accept'])->assertOk();
        $this->patchJson("/api/project-invitations/{$invitationId}", ['decision' => 'accept'])->assertOk();
        $this->getJson('/api/project-invitations')->assertOk()->assertJsonCount(0, 'invitations');
        $this->getJson($url)->assertOk()->assertJsonCount(2, 'members');
        $this->postJson("$url/invitations", ['identifier' => $outsider->username])->assertForbidden();
    }

    public function test_only_approved_ai_suggestions_become_tasks(): void
    {
        [$lead, $member, $outsider] = User::factory()->count(3)->create()->all();
        $project = Project::create(['name' => 'Portfolio', 'description' => 'Build a gallery and homepage.', 'created_by' => $lead->id]);
        $project->members()->attach([$lead->id, $member->id]);
        $other = Project::create(['name' => 'Another project', 'created_by' => $lead->id]);
        $other->members()->attach($lead->id);
        $foreignSuggestion = $other->taskSuggestions()->create(['title' => 'Foreign', 'description' => 'Other project']);
        $url = "/api/projects/{$project->id}";
        Http::fake(['*/api/generate' => Http::response(['response' => json_encode(['tasks' => [
            ['title' => 'Build gallery', 'description' => 'Show portfolio items in a grid.'],
            ['title' => 'Build homepage', 'description' => 'Introduce the portfolio.'],
        ]])])]);

        Sanctum::actingAs($member);
        $this->postJson("$url/task-suggestions")->assertForbidden();
        Http::assertNothingSent();

        Sanctum::actingAs($lead);
        $this->postJson("$url/task-suggestions")->assertOk()->assertJsonCount(2, 'suggestions');
        Http::assertSent(fn ($request) => str_contains($request['prompt'], 'Build a gallery and homepage.'));
        $suggestions = $project->taskSuggestions()->orderBy('id')->get();
        $this->assertDatabaseCount('tasks', 0);
        $this->postJson("$url/task-suggestions")->assertOk()->assertJsonCount(2, 'suggestions');

        $approve = "$url/task-suggestions/{$suggestions[0]->id}";
        $decline = "$url/task-suggestions/{$suggestions[1]->id}";
        $this->patchJson("$url/task-suggestions/{$foreignSuggestion->id}", ['decision' => 'decline'])->assertNotFound();
        $this->patchJson($approve, ['decision' => 'approve', 'assignee_id' => $outsider->id])->assertUnprocessable();

        Sanctum::actingAs($member);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'suggestions');
        $this->patchJson($approve, ['decision' => 'approve', 'assignee_id' => $member->id])->assertForbidden();

        Sanctum::actingAs($lead);
        $this->patchJson($approve, ['decision' => 'approve', 'assignee_id' => $member->id])
            ->assertOk()->assertJsonPath('suggestion.status', 'approved')
            ->assertJsonPath('task.status', 'todo')->assertJsonPath('task.assignee.id', $member->id);
        $this->patchJson($approve, ['decision' => 'approve', 'assignee_id' => $member->id])->assertOk();
        $this->patchJson($decline, ['decision' => 'decline'])->assertOk()->assertJsonPath('suggestion.status', 'declined');
        $this->patchJson($decline, ['decision' => 'approve', 'assignee_id' => $member->id])->assertConflict();
        $this->getJson("$url/tasks")->assertOk()->assertJsonCount(1, 'tasks')
            ->assertJsonPath('tasks.0.title', 'Build gallery')->assertJsonPath('tasks.0.assignee_id', $member->id);
    }

    public function test_unavailable_ollama_leaves_manual_task_creation_usable(): void
    {
        $lead = User::factory()->create();
        Sanctum::actingAs($lead);
        $project = Project::create(['name' => 'Portfolio', 'description' => 'Build a portfolio.', 'created_by' => $lead->id]);
        $project->members()->attach($lead->id);
        $url = "/api/projects/{$project->id}";
        Http::fake(['*/api/generate' => Http::response([], 503)]);
        $this->postJson("$url/task-suggestions")->assertServiceUnavailable();
        $this->assertDatabaseCount('task_suggestions', 0);
        $this->postJson("$url/tasks", ['title' => 'Draft landing page', 'assignee_id' => $lead->id])->assertCreated();
    }
}
