<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminProjectHealthTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_counts_deadline_boundaries_and_distributes_unfinished_work(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $member = User::factory()->create();
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Due this week', 'created_by' => $admin->id, 'deadline' => today()->addDays(7)]);
        $project->members()->attach([$admin->id, $member->id]);
        Project::create(['name' => 'Due later', 'created_by' => $admin->id, 'deadline' => today()->addDays(8)]);
        Project::create(['name' => 'Ended', 'created_by' => $admin->id, 'deadline' => today(), 'status' => 'ended']);
        $task = $project->tasks()->create(['title' => 'Overdue', 'assignee_id' => $admin->id, 'due_date' => today()->subDay()]);
        $task->blockers()->create(['description' => 'Awaiting help', 'reported_by' => $admin->id]);
        $task->blockers()->create(['description' => 'Resolved issue', 'reported_by' => $admin->id, 'status' => 'resolved']);
        $project->tasks()->create(['title' => 'Upcoming', 'assignee_id' => $admin->id]);
        $project->tasks()->create(['title' => 'In review', 'assignee_id' => $admin->id, 'status' => 'review']);
        $project->tasks()->create(['title' => 'Unassigned']);
        $project->tasks()->create(['title' => 'Done', 'assignee_id' => $member->id, 'status' => 'done', 'due_date' => today()->subDay()]);

        $this->getJson('/api/admin/reports')->assertOk()
            ->assertJsonPath('upcoming.total', 1)->assertJsonPath('upcoming.data.0.id', $project->id)
            ->assertJsonPath('stats.completion_rate', 20);
        $this->getJson("/api/admin/reports/projects/{$project->id}")->assertOk()
            ->assertJsonPath('stats.overdue_tasks', 1)->assertJsonPath('stats.open_blockers', 1)
            ->assertJsonPath('workload.0.user_id', $admin->id)->assertJsonPath('workload.0.unfinished', 3)
            ->assertJsonPath('workload.1.user_id', $member->id)->assertJsonPath('workload.1.unfinished', 0)
            ->assertJsonPath('workload.2.name', 'Unassigned')->assertJsonPath('workload.2.unfinished', 1)
            ->assertJsonPath('risks', ['overdue_tasks', 'open_blockers', 'uneven_workload']);
    }
}
