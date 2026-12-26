<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentTaskBoardTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_board_scopes_tasks_assignments_and_status_updates(): void
    {
        [$lead, $assignee, $teammate, $outsider] = User::factory()->count(4)->create()->all();
        $project = Project::factory()->for($lead, 'leader')->create(['name' => 'Shared project']);
        $project->members()->attach([$lead->id, $assignee->id, $teammate->id]);
        $other = Project::factory()->for($outsider, 'leader')->create(['name' => 'Other project']);
        $otherTask = $other->tasks()->create(['title' => 'Private task', 'assignee_id' => $outsider->id]);
        $url = "/api/projects/{$project->id}/tasks";

        $this->getJson($url)->assertUnauthorized();
        Sanctum::actingAs($lead);
        $this->getJson($url)->assertOk()->assertJsonCount(3, 'members')->assertJsonCount(0, 'tasks');
        $this->postJson($url, ['title' => 'Prepare demo', 'assignee_id' => $outsider->id])
            ->assertUnprocessable()->assertJsonValidationErrors('assignee_id');
        $id = $this->postJson($url, [
            'title' => 'Prepare demo', 'assignee_id' => $assignee->id, 'status' => 'done',
        ])->assertCreated()->assertJsonPath('task.status', 'todo')->json('task.id');

        Sanctum::actingAs($teammate);
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'tasks');
        $this->postJson($url, ['title' => 'Unauthorized', 'assignee_id' => $assignee->id])->assertForbidden();
        $this->patchJson("$url/$id", ['status' => 'done'])->assertForbidden();

        Sanctum::actingAs($assignee);
        $this->patchJson("$url/{$otherTask->id}", ['status' => 'done'])->assertNotFound();
        $this->patchJson("$url/$id", ['status' => 'invalid'])->assertUnprocessable();
        $this->patchJson("$url/$id", ['status' => 'progress'])->assertOk();
        $this->patchJson("$url/$id", ['status' => 'done', 'title' => 'Unauthorized rename'])
            ->assertOk()->assertJsonPath('task.title', 'Prepare demo');

        Sanctum::actingAs($outsider);
        $this->getJson($url)->assertForbidden();
        $this->patchJson("$url/$id", ['status' => 'todo'])->assertForbidden();

        Sanctum::actingAs($lead);
        $this->getJson($url)->assertOk()->assertJsonPath('tasks.0.status', 'done');
    }
}
