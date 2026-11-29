<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminTaskManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_task_crud_filters_assignment_status_and_blockers(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $member = User::factory()->create();
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Task project', 'created_by' => $admin->id]);
        $project->members()->attach($member);
        $other = Project::create(['name' => 'Other project', 'created_by' => $admin->id]);
        $data = [
            'project_id' => $project->id,
            'title' => 'Prepare demo',
            'status' => 'review',
            'priority' => 'high',
            'assignee_id' => $member->id,
            'due_date' => '2030-03-01',
        ];

        $this->postJson('/api/admin/tasks', [...$data, 'assignee_id' => $admin->id])
            ->assertUnprocessable()->assertJsonValidationErrors('assignee_id');
        $id = $this->postJson('/api/admin/tasks', $data)
            ->assertCreated()->assertJsonPath('task.assignee.id', $member->id)->json('task.id');
        $url = "/api/admin/tasks/{$id}";

        $task = Task::findOrFail($id);
        $task->blockers()->create(['description' => 'Awaiting review', 'reported_by' => $member->id]);
        $this->getJson($url)->assertOk()
            ->assertJsonPath('task.blockers.0.description', 'Awaiting review')
            ->assertJsonPath('task.blockers.0.reporter.id', $member->id);
        $this->getJson("/api/admin/tasks?project_id={$project->id}&status=review&priority=high&assignee_id={$member->id}")
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.open_blockers_count', 1);
        $this->getJson("/api/admin/tasks?project_id={$other->id}")->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/admin/tasks?attention=blocked')->assertOk()->assertJsonPath('data.0.id', $id);

        $this->patchJson($url, ['project_id' => $other->id])->assertUnprocessable();
        $this->patchJson($url, ['status' => 'done'])->assertOk()->assertJsonPath('task.status', 'done');
        $this->getJson("/api/admin/projects/{$project->id}")->assertOk()->assertJsonPath('project.completed_tasks_count', 1);
        $this->patchJson($url, ['title' => 'Revised demo', 'assignee_id' => null])
            ->assertOk()->assertJsonPath('task.title', 'Revised demo')->assertJsonPath('task.assignee', null);
        $this->deleteJson($url)->assertNoContent();
        $this->getJson($url)->assertNotFound();
        $this->assertDatabaseCount('task_blockers', 0);
    }
}
