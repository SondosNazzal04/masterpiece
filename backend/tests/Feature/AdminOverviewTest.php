<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminOverviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_empty_overview_has_no_completion_rate(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));

        $this->getJson('/api/admin/overview')->assertOk()
            ->assertJsonPath('stats.total_users', 1)
            ->assertJsonPath('stats.total_tasks', 0)
            ->assertJsonPath('stats.completion_rate', null)
            ->assertJsonCount(0, 'recent_projects');
    }

    public function test_overview_uses_database_data_and_date_boundaries(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $student = User::factory()->create(['status' => 'suspended']);
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Website', 'created_by' => $student->id, 'github_url' => 'https://github.com/example/website']);
        $project->tasks()->create(['title' => 'Complete', 'status' => 'done', 'due_date' => today()->subDay()]);
        $project->tasks()->create(['title' => 'Due today', 'due_date' => today()]);
        $overdue = $project->tasks()->create(['title' => 'Past due', 'due_date' => today()->subDay()]);
        $overdue->blockers()->create(['description' => 'Blocked', 'reported_by' => $student->id]);
        $overdue->blockers()->create(['description' => 'Resolved', 'status' => 'resolved', 'reported_by' => $student->id]);

        $this->getJson('/api/admin/overview')->assertOk()
            ->assertJsonPath('stats.total_users', 2)
            ->assertJsonPath('stats.active_users', 1)
            ->assertJsonPath('stats.suspended_users', 1)
            ->assertJsonPath('stats.new_registrations', 2)
            ->assertJsonPath('stats.total_projects', 1)
            ->assertJsonPath('stats.active_projects', 1)
            ->assertJsonPath('stats.github_projects', 1)
            ->assertJsonPath('activity.6.registrations', 2)
            ->assertJsonCount(7, 'activity')
            ->assertJsonMissingPath('recent_users.0.email')
            ->assertJsonPath('stats.total_tasks', 3)
            ->assertJsonPath('stats.completion_rate', 33.3)
            ->assertJsonPath('stats.overdue_tasks', 1)
            ->assertJsonPath('stats.open_blockers', 1)
            ->assertJsonPath('recent_users.0.id', $student->id)
            ->assertJsonPath('recent_projects.0.leader.name', $student->name);
    }
}
