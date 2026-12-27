<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_edit_their_profile_and_username_stays_unique(): void
    {
        [$user, $other] = User::factory()->count(2)->create()->all();
        Sanctum::actingAs($user);

        $this->patchJson('/api/user/profile', ['name' => 'New name', 'username' => $other->username])
            ->assertUnprocessable()->assertJsonValidationErrors('username');
        $this->patchJson('/api/user/profile', [
            'name' => 'New name', 'username' => 'new-name', 'email' => 'changed@example.test',
        ])->assertOk()->assertJsonPath('user.name', 'New name')
            ->assertJsonPath('user.username', 'new-name')->assertJsonPath('user.email', $user->email);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('user.username', 'new-name');
    }

    public function test_saved_teammates_are_private_and_removable(): void
    {
        [$user, $teammate, $other] = User::factory()->count(3)->create()->all();
        Sanctum::actingAs($user);
        $url = '/api/user/connections';

        $this->postJson($url, ['identifier' => $user->username])
            ->assertUnprocessable()->assertJsonValidationErrors('identifier');
        $this->postJson($url, ['identifier' => $teammate->email])->assertOk()
            ->assertJsonPath('connection.id', $teammate->id)->assertJsonMissingPath('connection.email');
        $this->postJson($url, ['identifier' => $teammate->username])->assertOk();
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'connections');

        Sanctum::actingAs($other);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'connections');
        $this->deleteJson("$url/{$teammate->id}")->assertOk();

        Sanctum::actingAs($user);
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'connections');
        $this->deleteJson("$url/{$teammate->id}")->assertOk();
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'connections');
        $this->assertDatabaseCount('memberships', 0);
    }
}
