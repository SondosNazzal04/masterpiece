<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminProjectExplanationTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_calculated_metrics_are_sent_to_ollama_and_project_data_is_unchanged(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'name' => 'Private student name']);
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Private project name', 'created_by' => $admin->id]);
        $project->members()->attach($admin);
        $task = $project->tasks()->create(['title' => 'Private title', 'status' => 'todo', 'due_date' => today()->subDay(), 'assignee_id' => $admin->id]);
        config(['services.ollama.url' => 'http://127.0.0.1:11434', 'services.ollama.model' => 'qwen3.5:4b']);
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/generate' => Http::response(['response' => 'Review the overdue task with your team.'])]);

        $this->postJson("/api/admin/reports/projects/{$project->id}/explanation")
            ->assertOk()->assertJsonPath('state', 'available')->assertJsonPath('explanation', 'Review the overdue task with your team.');
        Http::assertSent(function (Request $request) {
            $facts = json_decode($request['prompt'], true);

            return $request['model'] === 'qwen3.5:4b' && $request['stream'] === false && $request['think'] === false
                && $facts === [
                    'total_tasks' => 1, 'completed_tasks' => 0, 'completion_rate' => 0,
                    'overdue_tasks' => 1, 'open_blockers' => 0, 'risk_flags' => ['overdue_tasks'],
                    'assigned_workload' => [1], 'unassigned_tasks' => 0,
                ];
        });
        $this->assertDatabaseHas('tasks', ['id' => $task->id, 'status' => 'todo', 'assignee_id' => $admin->id]);
    }

    public function test_connection_failure_preserves_the_read_only_report(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Portfolio', 'created_by' => $admin->id]);
        Http::fake(['*' => Http::failedConnection()]);

        $this->postJson("/api/admin/reports/projects/{$project->id}/explanation")
            ->assertOk()->assertJsonPath('state', 'unavailable')->assertJsonMissingPath('explanation');
        $this->getJson("/api/admin/reports/projects/{$project->id}")
            ->assertOk()->assertJsonPath('stats.total_tasks', 0);
    }
}
