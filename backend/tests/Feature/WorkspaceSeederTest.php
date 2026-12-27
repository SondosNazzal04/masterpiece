<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class WorkspaceSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_workspace_seeds_students_and_assignments_once(): void
    {
        $original = User::factory()->create(['role' => 'admin'])->refresh();
        $password = 'local-starter-password';

        $this->artisan('db:seed', ['--class' => 'WorkspaceSeeder'])
            ->expectsQuestion('Password for the new local student accounts', $password)->assertSuccessful();
        $this->artisan('db:seed', ['--class' => 'WorkspaceSeeder'])
            ->expectsOutput('The starter workspace is already loaded.')->assertSuccessful();

        $this->assertDatabaseCount('users', 9);
        $this->assertDatabaseCount('projects', 4);
        $this->assertDatabaseCount('tasks', 24);
        $this->assertDatabaseCount('task_dods', 24);
        $this->assertDatabaseCount('task_blockers', 2);
        $this->assertDatabaseCount('github_issue_tokens', 0);
        $accounts = User::where('role', 'user')->get();
        $this->assertTrue($accounts->every(fn (User $account) => Hash::check($password, $account->password)));
        $this->assertSame($original->getAttributes(), $original->fresh()->getAttributes());

        foreach (Project::with(['members', 'tasks'])->get() as $project) {
            $this->assertNull($project->github_url);
            $memberIds = $project->members->modelKeys();
            $this->assertContains($project->created_by, $memberIds);
            foreach ($project->tasks->whereNotNull('assignee_id') as $task) {
                $this->assertContains($task->assignee_id, $memberIds);
            }
        }
    }

    public function test_workspace_preserves_a_colliding_account(): void
    {
        $existing = User::factory()->create(['username' => 'aisha-mansour'])->refresh();

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('A starter account identifier is already in use.');

        try {
            $this->artisan('db:seed', ['--class' => 'WorkspaceSeeder'])->run();
        } finally {
            $this->assertDatabaseCount('users', 1);
            $this->assertDatabaseCount('projects', 0);
            $this->assertSame($existing->getAttributes(), $existing->fresh()->getAttributes());
        }
    }
}
