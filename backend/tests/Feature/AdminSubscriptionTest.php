<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    public function test_manual_premium_access_never_creates_payment_metrics(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $student = User::factory()->create();
        Sanctum::actingAs($admin);
        $resource = "/api/admin/users/{$student->id}";

        $this->getJson('/api/admin/subscriptions')->assertOk()->assertJsonPath('counts.free_users', 1)
            ->assertJsonPath('counts.premium_users', 0)->assertJsonMissingPath('revenue');
        $this->postJson("{$resource}/premium", ['ends_on' => today()->toDateString()])
            ->assertCreated()->assertJsonPath('subscription.status', 'active');
        $this->postJson("{$resource}/premium")->assertUnprocessable();
        $this->getJson('/api/admin/users?plan=premium')->assertOk()->assertJsonPath('data.0.id', $student->id);
        $this->getJson($resource)->assertOk()->assertJsonPath('premium.plan.code', 'premium');
        $this->getJson('/api/admin/overview')->assertOk()->assertJsonPath('plans.premium_users', 1);
        $this->patchJson("{$resource}/premium/cancel")->assertOk()->assertJsonPath('subscription.status', 'cancelled');
        $this->getJson('/api/admin/subscriptions?status=cancelled')->assertOk()
            ->assertJsonPath('counts.free_users', 1)->assertJsonPath('grants.total', 1);
        $this->assertDatabaseCount('subscriptions', 1);
    }

    public function test_students_cannot_grant_premium_or_view_platform_subscriptions(): void
    {
        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $this->postJson("/api/admin/users/{$student->id}/premium")->assertForbidden();
        $this->getJson('/api/admin/subscriptions')->assertForbidden();
        $this->assertDatabaseCount('subscriptions', 0);
    }
}
