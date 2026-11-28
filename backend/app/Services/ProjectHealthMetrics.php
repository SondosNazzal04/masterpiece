<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;
use App\Models\TaskBlocker;

class ProjectHealthMetrics
{
    public function taskCounts(?Project $project = null): array
    {
        $tasks = Task::query()->when($project, fn ($query) => $query->where('project_id', $project->id));
        $total = (clone $tasks)->count();
        $done = (clone $tasks)->where('status', 'done')->count();
        $blockers = TaskBlocker::where('status', 'open')
            ->when($project, fn ($query) => $query->whereRelation('task', 'project_id', $project->id));

        return [
            'total_tasks' => $total,
            'completed_tasks' => $done,
            'completion_rate' => $total ? round($done * 100 / $total, 1) : null,
            'overdue_tasks' => $tasks->overdue()->count(),
            'open_blockers' => $blockers->count(),
        ];
    }

    public function report(Project $project): array
    {
        $stats = $this->taskCounts($project);
        $assigned = $project->tasks()->where('status', '!=', 'done')
            ->selectRaw('assignee_id, COUNT(*) AS task_count')
            ->groupBy('assignee_id')->with('assignee:id,name')->get();
        $workload = $project->members()->get(['users.id', 'users.name'])
            ->mapWithKeys(fn ($member) => [$member->id => ['user_id' => $member->id, 'name' => $member->name, 'unfinished' => 0]]);
        $memberCount = $workload->count();

        foreach ($assigned->whereNotNull('assignee_id') as $assignment) {
            $workload->put($assignment->assignee_id, [
                'user_id' => $assignment->assignee_id,
                'name' => $assignment->assignee?->name ?? 'Former team member',
                'unfinished' => (int) $assignment->task_count,
            ]);
        }

        $assignedCount = $workload->sum('unfinished');
        $unassigned = (int) ($assigned->firstWhere('assignee_id', null)?->task_count ?? 0);

        return [
            'stats' => $stats,
            'workload' => $workload->sortByDesc('unfinished')->values()->push([
                'user_id' => null, 'name' => 'Unassigned', 'unfinished' => $unassigned,
            ]),
            'risks' => array_keys(array_filter([
                'overdue_tasks' => $stats['overdue_tasks'] > 0,
                'open_blockers' => $stats['open_blockers'] > 0,
                'uneven_workload' => $memberCount >= 2 && $assignedCount >= 3
                    && $workload->max('unfinished') > $assignedCount / 2,
            ])),
        ];
    }
}
