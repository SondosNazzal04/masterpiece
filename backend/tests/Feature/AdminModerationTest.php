<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminModerationTest extends TestCase
{
    use RefreshDatabase;

    public function test_reporters_can_only_report_accessible_content_and_review_is_explicit(): void
    {
        $lead = User::factory()->create();
        $reporter = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $project = Project::create(['name' => 'Project', 'description' => 'Example report content', 'created_by' => $lead->id]);
        $body = ['target_type' => 'project', 'target_id' => $project->id, 'field' => 'description', 'reason' => 'Example report reason'];

        Sanctum::actingAs($reporter);
        $this->postJson('/api/content-reports', $body)->assertNotFound();
        $project->members()->attach($reporter);
        $id = $this->postJson('/api/content-reports', $body)->assertCreated()->assertJsonPath('status', 'pending')->json('id');
        $this->assertSame('active', $lead->refresh()->status);
        $this->getJson('/api/admin/moderation')->assertForbidden();

        Sanctum::actingAs($admin);
        $this->getJson('/api/admin/overview')->assertOk()->assertJsonPath('stats.pending_reports', 1);
        $this->getJson("/api/admin/moderation/{$id}")->assertOk()->assertJsonPath('report.subject.id', $lead->id)
            ->assertJsonPath('report.snapshot', 'Example report content')->assertJsonPath('content_changed', false);
        $this->patchJson("/api/admin/moderation/{$id}", ['action' => 'redact', 'note' => 'Reviewed the reported text.'])
            ->assertOk()->assertJsonPath('report.status', 'resolved');
        $this->assertNull($project->refresh()->description);
        $this->assertSame('active', $lead->refresh()->status);
        $this->patchJson("/api/admin/moderation/{$id}", ['action' => 'suspend', 'note' => 'Second action'])
            ->assertUnprocessable();
    }

    public function test_warnings_are_private_and_review_does_not_overwrite_changed_content(): void
    {
        $lead = User::factory()->create();
        $member = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $project = Project::create(['name' => 'Old title', 'created_by' => $lead->id]);
        $project->members()->attach($member);
        Sanctum::actingAs($member);
        $id = $this->postJson('/api/content-reports', [
            'target_type' => 'project', 'target_id' => $project->id, 'field' => 'name', 'reason' => 'Example reason',
        ])->assertCreated()->json('id');
        $project->update(['name' => 'New title']);

        Sanctum::actingAs($admin);
        $this->patchJson("/api/admin/moderation/{$id}", ['action' => 'redact', 'note' => 'Review'])->assertUnprocessable();
        $this->patchJson("/api/admin/moderation/{$id}", ['action' => 'warn', 'note' => 'Please follow the project rules.'])->assertOk();
        $this->assertSame('New title', $project->refresh()->name);
        $this->assertSame('active', $lead->refresh()->status);

        Sanctum::actingAs($member);
        $this->getJson('/api/moderation/warnings')->assertOk()->assertJsonPath('total', 0);
        Sanctum::actingAs($lead);
        $this->getJson('/api/moderation/warnings')->assertOk()->assertJsonPath('data.0.review_note', 'Please follow the project rules.');
    }
}
