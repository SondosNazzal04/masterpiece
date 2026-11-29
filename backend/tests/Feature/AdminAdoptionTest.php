<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminAdoptionTest extends TestCase
{
    use RefreshDatabase;

    public function test_insights_return_aggregate_counts_and_the_free_cohort(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $lead = User::factory()->create();
        $member = User::factory()->create();
        $project = Project::create(['name' => 'Project', 'created_by' => $lead->id, 'github_url' => 'https://github.com/example/project']);
        $project->members()->attach([$lead->id, $member->id]);
        $project->tasks()->create(['title' => 'Task', 'assignee_id' => $lead->id]);

        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/users/{$member->id}/premium")->assertCreated();
        $this->getJson('/api/admin/adoption')->assertOk()
            ->assertJsonPath('github_projects', 1)->assertJsonPath('students_in_github_projects', 2)
            ->assertJsonPath('free_students_in_github_projects', 1)->assertJsonPath('free_students_with_recent_tasks', 1)
            ->assertJsonPath('active_project_work', 1)->assertDontSee('github.com')->assertDontSee($lead->email);
    }
}
