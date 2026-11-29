<?php

namespace App\Http\Controllers;

use App\Models\ContentReport;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ContentReportController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $typeInput = $request->input('target_type');
        $fields = is_string($typeInput) ? (ContentReport::FIELDS[$typeInput] ?? []) : [];
        $report = $request->validate([
            'target_type' => ['required', Rule::in(array_keys(ContentReport::FIELDS))],
            'target_id' => ['required', 'integer', 'min:1'],
            'field' => ['required', Rule::in($fields)],
            'reason' => ['required', 'string', 'max:1000'],
        ]);
        $reporter = $request->user();
        $projectAccess = fn (Builder $projects) => $projects->where(fn ($accessible) => $accessible
            ->where('projects.created_by', $reporter->id)
            ->orWhereHas('members', fn ($members) => $members->where('users.id', $reporter->id)));

        $targets = ContentReport::targets($report['target_type']);
        $target = match ($report['target_type']) {
            'project' => $projectAccess($targets)->findOrFail($report['target_id']),
            'task' => $targets->whereHas('project', $projectAccess)->findOrFail($report['target_id']),
            'user' => $targets->where('id', '!=', $reporter->id)->where('role', 'user')
                ->where(fn ($query) => $query->whereHas('projects', $projectAccess)->orWhereHas('createdProjects', $projectAccess))
                ->findOrFail($report['target_id']),
        };

        $content = (string) $target->{$report['field']};
        if (trim($content) === '') {
            throw ValidationException::withMessages(['field' => 'There is no content to report for this field.']);
        }

        $created = ContentReport::create([
            ...$report,
            'reported_by' => $reporter->id,
            'subject_user_id' => match (true) {
                $target instanceof User => $target->id,
                $target instanceof Project => $target->created_by,
                default => null,
            },
            'snapshot' => Str::limit($content, 2000, ''),
            'content_hash' => hash('sha256', $content),
        ]);

        return response()->json(['id' => $created->id, 'status' => 'pending'], 201);
    }

    public function warnings(Request $request): JsonResponse
    {
        return response()->json(ContentReport::where('subject_user_id', $request->user()->id)->where('action', 'warn')
            ->latest('reviewed_at')->paginate(20, ['id', 'review_note', 'reviewed_at']));
    }
}
