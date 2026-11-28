<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminUserManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_search_filter_and_inspect_users(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $student = User::factory()->create(['username' => 'searchable-student']);
        User::factory()->create(['username' => 'searchable-other', 'status' => 'suspended']);
        $lead = Project::create(['name' => 'Led project', 'created_by' => $student->id]);
        $membership = Project::create(['name' => 'Joined project', 'created_by' => $admin->id]);
        $membership->members()->attach($student);
        $headers = ['Authorization' => 'Bearer '.$admin->createToken('test')->plainTextToken];

        $this->getJson('/api/admin/users?search=searchable&role=user&status=active', $headers)
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $student->id)
            ->assertJsonMissingPath('data.0.password');

        $this->getJson("/api/admin/users/{$student->id}", $headers)->assertOk()
            ->assertJsonPath('user.created_projects.0.id', $lead->id)
            ->assertJsonPath('user.projects.0.id', $membership->id);
    }

    public function test_status_updates_deny_existing_tokens_until_reactivated(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $student = User::factory()->create();
        $headers = ['Authorization' => 'Bearer '.$admin->createToken('test')->plainTextToken];
        $studentHeaders = ['Authorization' => 'Bearer '.$student->createToken('test')->plainTextToken];

        $this->patchJson("/api/admin/users/{$admin->id}", ['status' => 'suspended'], $headers)
            ->assertUnprocessable();
        $this->patchJson("/api/admin/users/{$student->id}", ['status' => 'suspended'], $headers)
            ->assertOk()->assertJsonPath('user.status', 'suspended');

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/projects', $studentHeaders)->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->patchJson("/api/admin/users/{$student->id}", ['status' => 'active'], $headers)
            ->assertOk()->assertJsonPath('user.status', 'active');
    }
}
