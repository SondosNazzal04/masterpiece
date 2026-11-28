<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DemoSetupTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_data_is_opt_in_and_repeatable(): void
    {
        $existing = User::factory()->create()->refresh();
        $original = $existing->getAttributes();

        $this->artisan('teamflow:demo')->expectsOutput('Demo records added.')->assertSuccessful();
        $this->artisan('teamflow:demo')->expectsOutput('Demo records already exist.')->assertSuccessful();
        $this->assertDatabaseCount('users', 3);
        $this->assertDatabaseCount('projects', 1);
        $this->assertDatabaseCount('tasks', 3);
        $this->assertDatabaseCount('task_blockers', 1);
        $this->assertSame($original, $existing->refresh()->getAttributes());
    }

    public function test_demo_setup_preserves_an_account_with_a_matching_identifier(): void
    {
        $existing = User::factory()->create(['username' => 'teamflow-demo-noor'])->refresh();
        $original = $existing->getAttributes();

        $this->artisan('teamflow:demo')->assertFailed();
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('projects', 0);
        $this->assertSame($original, $existing->refresh()->getAttributes());
    }
}
