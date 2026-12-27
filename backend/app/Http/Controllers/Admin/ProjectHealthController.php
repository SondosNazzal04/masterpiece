<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Services\GitHubActivity;
use App\Services\OllamaProjectExplanation;
use App\Services\ProjectHealthMetrics;
use Illuminate\Http\JsonResponse;

class ProjectHealthController extends Controller
{
    public function index(ProjectHealthMetrics $metrics): JsonResponse
    {
        $upcoming = Project::where('status', 'active')
            ->where('deadline', '>=', today()->toDateString())
            ->where('deadline', '<', today()->addDays(8)->toDateString())
            ->withProgress()->orderBy('deadline')->orderBy('id')->paginate(20);

        return response()->json(['stats' => $metrics->taskCounts(), 'upcoming' => $upcoming]);
    }

    public function show(Project $project, ProjectHealthMetrics $metrics): JsonResponse
    {
        $repository = GitHubActivity::repository($project->github_url ?? '');

        return response()->json([
            'project' => [
                ...$project->only(['id', 'name', 'deadline', 'status']),
                'github_url' => $repository ? 'https://github.com/'.implode('/', $repository) : null,
            ],
            ...$metrics->report($project),
        ]);
    }

    public function explain(Project $project, ProjectHealthMetrics $metrics, OllamaProjectExplanation $ollama): JsonResponse
    {
        $report = $metrics->report($project);
        $explanation = $ollama->explain([
            ...$report['stats'],
            'risk_flags' => $report['risks'],
            'assigned_workload' => $report['workload']->whereNotNull('user_id')->pluck('unfinished')->values()->all(),
            'unassigned_tasks' => $report['workload']->last()['unfinished'],
        ]);

        if ($explanation === null) {
            return response()->json(['state' => 'unavailable', 'message' => 'Ollama is unavailable or its model is still loading. The calculated findings are available above.']);
        }

        return response()->json(['state' => 'available', 'explanation' => $explanation]);
    }
}
