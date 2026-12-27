<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\PendingCommand;
use Tests\TestCase;

class AdminAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_get_json_from_protected_admin_and_project_routes(): void
    {
        $this->get('/api/admin/user')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');
        $this->get('/api/projects')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');
        $this->getJson('/api/projects')->assertUnauthorized();
    }

    public function test_admin_can_sign_in_and_out_with_a_real_bearer_token(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $response = $this->postJson('/api/admin/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('user.id', $admin->id)->assertJsonMissingPath('user.password');
        $headers = ['Authorization' => 'Bearer '.$response->json('token')];

        $this->getJson('/api/admin/user', $headers)->assertOk()->assertJsonPath('user.id', $admin->id);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/admin/logout', [], $headers)->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/user', $headers)->assertUnauthorized();
    }

    public function test_shared_login_issues_an_expiring_admin_session(): void
    {
        $this->freezeTime();
        $admin = User::factory()->create(['role' => 'admin']);

        $response = $this->postJson('/api/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('user.role', 'admin');
        $headers = ['Authorization' => 'Bearer '.$response->json('token')];

        $this->assertSame(now()->addHours(8)->timestamp, $admin->tokens()->sole()->expires_at->timestamp);
        $this->getJson('/api/admin/overview', $headers)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/logout', [], $headers)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/overview', $headers)->assertUnauthorized();
    }

    public function test_public_registration_only_creates_student_accounts(): void
    {
        $response = $this->postJson('/api/register', [
            'name' => 'Demo Student',
            'username' => 'demo-student',
            'email' => 'demo-student@example.test',
            'password' => 'student-password',
            'password_confirmation' => 'student-password',
            'role' => 'admin',
        ])->assertCreated()->assertJsonPath('user.role', 'user');

        $this->getJson('/api/admin/overview', ['Authorization' => 'Bearer '.$response->json('token')])
            ->assertForbidden();
    }

    public function test_bad_credentials_are_rejected_without_a_token(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $this->postJson('/api/admin/login', ['email' => $admin->email, 'password' => 'incorrect'])
            ->assertUnauthorized()->assertJsonMissingPath('token');
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_regular_user_keeps_project_access_but_cannot_enter_admin_area(): void
    {
        $user = User::factory()->create();
        $studentLogin = $this->postJson('/api/login', ['email' => $user->email, 'password' => 'password'])->assertOk();
        $headers = ['Authorization' => 'Bearer '.$studentLogin->json('token')];

        $this->postJson('/api/admin/login', ['email' => $user->email, 'password' => 'password'])
            ->assertForbidden()->assertJsonMissingPath('token');
        $this->getJson('/api/admin/user', $headers)->assertForbidden();
        $this->postJson('/api/projects', ['name' => 'Student project'], $headers)
            ->assertCreated()->assertJsonPath('project.name', 'Student project');
        $this->getJson('/api/projects', $headers)->assertOk()->assertJsonPath('projects.0.name', 'Student project');
        $this->assertDatabaseHas('memberships', ['user_id' => $user->id]);
    }

    public function test_suspended_admin_cannot_sign_in_or_reuse_an_existing_token(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $token = $admin->createToken('existing')->plainTextToken;
        $admin->update(['status' => 'suspended']);

        $this->postJson('/api/admin/login', ['email' => $admin->email, 'password' => 'password'])->assertForbidden();
        $this->getJson('/api/admin/user', ['Authorization' => 'Bearer '.$token])->assertForbidden();
        $this->getJson('/api/projects', ['Authorization' => 'Bearer '.$token])->assertForbidden();
    }

    public function test_first_admin_setup_preserves_accounts_and_rejects_collisions(): void
    {
        $existing = User::factory()->create(['email' => 'existing@example.test']);
        $original = $existing->refresh()->getAttributes();
        $this->runSetup($existing->email)->assertExitCode(1);
        $this->assertDatabaseCount('users', 1);
        $this->assertSame($original, $existing->refresh()->getAttributes());

        $this->runSetup('admin@example.test')->assertExitCode(0);
        $admin = User::where('email', 'admin@example.test')->sole();
        $this->assertSame('admin', $admin->role);
        $this->assertSame('active', $admin->status);
        $this->assertTrue(Hash::check('isolated-test-password', $admin->password));
        $this->artisan('teamflow:admin')->expectsOutput('An administrator already exists.')->assertExitCode(1);
        $this->assertDatabaseCount('users', 2);
        $this->assertSame($original, $existing->refresh()->getAttributes());
    }

    private function runSetup(string $email): PendingCommand
    {
        return $this->artisan('teamflow:admin')
            ->expectsQuestion('Name', 'Test Admin')
            ->expectsQuestion('Username', 'test-admin')
            ->expectsQuestion('Email', $email)
            ->expectsQuestion('Password', 'isolated-test-password')
            ->expectsQuestion('Confirm password', 'isolated-test-password');
    }
}
