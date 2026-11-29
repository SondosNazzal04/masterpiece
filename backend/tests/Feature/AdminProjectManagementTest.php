<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminProjectManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_manages_projects_members_progress_and_search(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $leader = User::factory()->create();
        $member = User::factory()->create();
        $body = ['name' => 'Evaluation website', 'status' => 'active', 'deadline' => '2030-01-31', 'created_by' => $leader->id];

        $this->postJson('/api/admin/projects', [...$body, 'created_by' => 9999])->assertUnprocessable();
        $id = $this->postJson('/api/admin/projects', $body)->assertCreated()
            ->assertJsonPath('project.leader.id', $leader->id)
            ->assertJsonPath('project.members.0.id', $leader->id)->json('project.id');
        $url = "/api/admin/projects/{$id}";

        $this->putJson("{$url}/members/{$member->id}")->assertOk()->assertJsonCount(2, 'project.members');
        $this->putJson("{$url}/members/{$member->id}")->assertOk()->assertJsonCount(2, 'project.members');
        $this->patchJson($url, ['status' => 'ended', 'created_by' => $member->id])
            ->assertOk()->assertJsonPath('project.leader.id', $member->id)->assertJsonCount(2, 'project.members');

        $project = Project::findOrFail($id);
        $task = $project->tasks()->create(['title' => 'Finished task', 'status' => 'done']);
        $task->blockers()->create(['description' => 'Related blocker', 'reported_by' => $member->id]);
        $this->getJson($url)->assertOk()->assertJsonPath('project.completed_tasks_count', 1);
        $this->getJson('/api/admin/projects?search=website&status=ended')
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.members_count', 2);
        $this->getJson('/api/admin/projects?github=unlinked')
            ->assertOk()->assertJsonPath('data.0.github_connected', false);
        $this->getJson('/api/admin/projects?github=linked')->assertOk()->assertJsonPath('total', 0);

        $this->deleteJson($url)->assertNoContent();
        $this->getJson($url)->assertNotFound();
        $this->assertDatabaseCount('memberships', 0);
        $this->assertDatabaseCount('tasks', 0);
        $this->assertDatabaseCount('task_blockers', 0);
        $this->assertDatabaseCount('users', 3);
    }
}
