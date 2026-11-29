<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Membership;
use App\Models\Task;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TaskController extends Controller
{
    private const STATUSES = ['todo', 'progress', 'review', 'done'];

    private const PRIORITIES = ['low', 'medium', 'high'];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:200'],
            'project_id' => ['nullable', 'integer', 'min:1'],
            'assignee_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'priority' => ['nullable', Rule::in(self::PRIORITIES)],
            'attention' => ['nullable', Rule::in(['overdue', 'blocked'])],
        ]);

        $tasks = Task::with(['project:id,name', 'assignee:id,name'])
            ->withCount(['blockers as open_blockers_count' => fn ($query) => $query->where('status', 'open')])
            ->when(($filters['attention'] ?? null) === 'overdue', fn ($query) => $query->overdue())
            ->when(($filters['attention'] ?? null) === 'blocked', fn ($query) => $query->whereRelation('blockers', 'status', 'open'))
            ->when(isset($filters['search']), fn ($query) => $query->whereLike('title', "%{$filters['search']}%"));

        foreach (['project_id', 'assignee_id', 'status', 'priority'] as $field) {
            if (isset($filters[$field])) {
                $tasks->where($field, $filters[$field]);
            }
        }

        return response()->json($tasks->latest()->orderByDesc('id')->paginate(20));
    }

    public function store(Request $request): JsonResponse
    {
        return $this->details(Task::create($this->validateTask($request))->refresh(), 201);
    }

    public function show(Task $task): JsonResponse
    {
        return $this->details($task);
    }

    public function update(Request $request, Task $task): JsonResponse
    {
        $task->update($this->validateTask($request, $task));

        return $this->details($task);
    }

    public function destroy(Task $task): Response
    {
        $task->delete();

        return response()->noContent();
    }

    private function details(Task $task, int $status = 200): JsonResponse
    {
        return response()->json(['task' => $task->load([
            'project:id,name',
            'assignee:id,name,username',
            'blockers' => fn ($query) => $query->latest()->orderByDesc('id')->with('reporter:id,name'),
        ])], $status);
    }

    private function validateTask(Request $request, ?Task $task = null): array
    {
        $required = $task ? 'sometimes' : 'required';
        $data = $request->validate([
            'project_id' => [$required, 'required', 'integer', 'exists:projects,id'],
            'title' => [$required, 'required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:10000'],
            'status' => ['sometimes', 'required', Rule::in(self::STATUSES)],
            'priority' => ['sometimes', 'required', Rule::in(self::PRIORITIES)],
            'difficulty' => ['sometimes', 'required', 'integer', 'between:1,5'],
            'assignee_id' => ['nullable', 'integer', 'exists:users,id'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $projectId = (int) ($data['project_id'] ?? $task?->project_id);
        $assigneeId = array_key_exists('assignee_id', $data) ? $data['assignee_id'] : $task?->assignee_id;
        $changed = ! $task || $projectId !== (int) $task->project_id || (int) $assigneeId !== (int) $task->assignee_id;

        if ($changed && $assigneeId !== null
            && ! Membership::where('project_id', $projectId)->where('user_id', $assigneeId)->exists()) {
            throw ValidationException::withMessages(['assignee_id' => 'Choose a member of the selected project.']);
        }

        return $data;
    }
}
