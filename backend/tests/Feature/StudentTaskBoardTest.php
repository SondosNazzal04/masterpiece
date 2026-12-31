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

    public function test_lead_edits_selected_suggestions_and_existing_cards(): void
    {
        [$lead, $member] = User::factory()->count(2)->create()->all();
        $project = Project::factory()->for($lead, 'leader')->create(['name' => 'Demo']);
        $project->members()->attach([$lead->id, $member->id]);
        $draft = $project->taskSuggestions()->create(['title' => 'Draft', 'description' => 'Original']);
        $other = $project->taskSuggestions()->create(['title' => 'Later', 'description' => 'Later']);
        $url = "/api/projects/{$project->id}";
        Sanctum::actingAs($lead);
        $id = $this->patchJson("$url/task-suggestions/{$draft->id}", [
            'decision' => 'approve', 'title' => 'Edited', 'description' => 'Revised', 'assignee_id' => $member->id,
        ])->assertOk()->assertJsonPath('task.title', 'Edited')->assertJsonPath('suggestion.description', 'Revised')->json('task.id');
        $this->assertSame('pending', $other->fresh()->status);
        $details = ['title' => 'Updated card', 'description' => 'New details', 'assignee_id' => $lead->id];
        Sanctum::actingAs($member);
        $this->patchJson("$url/tasks/$id/details", $details)->assertForbidden();
        Sanctum::actingAs($lead);
        $this->patchJson("$url/tasks/$id/details", $details)->assertOk()->assertJsonPath('task.title', 'Updated card');
        $this->assertDatabaseHas('tasks', ['id' => $id, ...$details]);
    }

    public function test_only_the_member_lead_can_delete_a_task_from_its_own_project(): void
    {
        [$lead, $member, $outsider] = User::factory()->count(3)->create()->all();
        $project = Project::factory()->for($lead, 'leader')->create(['name' => 'Board']);
        $project->members()->attach([$lead->id, $member->id]);
        $other = Project::factory()->for($outsider, 'leader')->create(['name' => 'Other']);
        $task = $project->tasks()->create(['title' => 'Remove me', 'assignee_id' => $member->id]);
        $private = $other->tasks()->create(['title' => 'Private', 'assignee_id' => $outsider->id]);
        $url = "/api/projects/{$project->id}/tasks";

        foreach ([$member, $outsider] as $user) {
            Sanctum::actingAs($user);
            $this->deleteJson("$url/$task->id")->assertForbidden();
        }
        Sanctum::actingAs($lead);
        $this->deleteJson("$url/$private->id")->assertNotFound();
        $this->deleteJson("$url/$task->id")->assertOk();
        $this->getJson($url)->assertJsonCount(0, 'tasks');
        $this->assertDatabaseHas('tasks', ['id' => $private->id]);
    }

    public function test_ai_task_can_be_added_unassigned_and_assigned_later(): void
    {
        [$lead, $member] = User::factory()->count(2)->create()->all();
        $project = Project::factory()->for($lead, 'leader')->create(['name' => 'Demo']);
        $project->members()->attach([$lead->id, $member->id]);
        $draft = $project->taskSuggestions()->create(['title' => 'Review', 'description' => 'Review the demo']);
        Sanctum::actingAs($lead);
        $url = "/api/projects/{$project->id}";
        $id = $this->patchJson("$url/task-suggestions/$draft->id", ['decision' => 'approve'])
            ->assertOk()->assertJsonPath('task.assignee_id', null)->json('task.id');
        $this->assertDatabaseHas('tasks', ['id' => $id, 'assignee_id' => null]);
        $this->patchJson("$url/tasks/$id/details", ['title' => 'Review', 'assignee_id' => $member->id])
            ->assertOk()->assertJsonPath('task.assignee_id', $member->id);
    }
}
