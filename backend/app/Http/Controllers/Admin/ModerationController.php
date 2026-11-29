<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContentReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ModerationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(['pending', 'dismissed', 'resolved'])],
            'target_type' => ['nullable', Rule::in(array_keys(ContentReport::FIELDS))],
        ]);
        $reports = ContentReport::with(['reporter:id,name', 'subject:id,name,status'])
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['target_type'] ?? null, fn ($query, $type) => $query->where('target_type', $type))
            ->latest()->orderByDesc('id')->paginate(20);

        return response()->json($reports);
    }

    public function show(ContentReport $report): JsonResponse
    {
        $target = ContentReport::targets($report->target_type)->find($report->target_id);
        $current = $target ? (string) $target->{$report->field} : null;

        return response()->json([
            'report' => $report->load(['reporter:id,name', 'subject:id,name,role,status', 'reviewer:id,name']),
            'target_exists' => $target !== null,
            'content_changed' => $target && hash('sha256', $current) !== $report->content_hash,
            'current_content' => $target ? Str::limit($current, 2000, '') : null,
        ]);
    }

    public function update(Request $request, ContentReport $report): JsonResponse
    {
        $decision = $request->validate([
            'action' => ['required', Rule::in(['dismiss', 'redact', 'warn', 'suspend'])],
            'note' => ['required', 'string', 'max:1000'],
        ]);
        DB::transaction(function () use ($request, $report, $decision) {
            $case = ContentReport::lockForUpdate()->findOrFail($report->id);
            if ($case->status !== 'pending') {
                throw ValidationException::withMessages(['action' => 'This report has already been reviewed.']);
            }

            if ($decision['action'] === 'redact') {
                $this->redact($case);
            }

            if (in_array($decision['action'], ['warn', 'suspend'], true)) {
                $subject = User::whereKey($case->subject_user_id)->where('role', 'user')->lockForUpdate()->first();
                if (! $subject) {
                    throw ValidationException::withMessages(['action' => 'This report has no eligible account for that action.']);
                }
                if ($decision['action'] === 'suspend') {
                    $subject->update(['status' => 'suspended']);
                }
            }

            $case->update([
                'status' => $decision['action'] === 'dismiss' ? 'dismissed' : 'resolved',
                'action' => $decision['action'],
                'review_note' => $decision['note'],
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ]);
        });

        return $this->show($report->refresh());
    }

    private function redact(ContentReport $report): void
    {
        if ($report->target_type === 'user') {
            throw ValidationException::withMessages(['action' => 'Use an account action for profile reports.']);
        }

        $target = ContentReport::targets($report->target_type)->lockForUpdate()->find($report->target_id);
        if (! $target || hash('sha256', (string) $target->{$report->field}) !== $report->content_hash) {
            throw ValidationException::withMessages(['action' => 'The reported content has changed or is gone. Review the current content before deciding.']);
        }

        $target->setAttribute($report->field, $report->field === 'description' ? null : '[Removed by moderation]')->save();
    }
}
