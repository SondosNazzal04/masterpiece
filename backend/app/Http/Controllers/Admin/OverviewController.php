<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContentReport;
use App\Models\Project;
use App\Models\Subscription;
use App\Models\User;
use App\Services\ProjectHealthMetrics;
use Illuminate\Http\JsonResponse;

class OverviewController extends Controller
{
    public function __invoke(ProjectHealthMetrics $metrics): JsonResponse
    {
        $start = today()->subDays(6);
        $end = $start->copy()->addDays(7);
        $registrations = User::where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->selectRaw('DATE(created_at) AS day, COUNT(*) AS total')->groupBy('day')->pluck('total', 'day');
        $projectStarts = Project::where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->selectRaw('DATE(created_at) AS day, COUNT(*) AS total')->groupBy('day')->pluck('total', 'day');
        $activity = collect(range(0, 6))->map(function ($offset) use ($start, $registrations, $projectStarts) {
            $day = $start->copy()->addDays($offset)->toDateString();

            return ['date' => $day, 'registrations' => (int) ($registrations[$day] ?? 0), 'projects' => (int) ($projectStarts[$day] ?? 0)];
        });

        return response()->json([
            'stats' => [
                'total_users' => User::count(),
                'active_users' => User::where('status', 'active')->count(),
                'suspended_users' => User::where('status', 'suspended')->count(),
                'new_registrations' => $activity->sum('registrations'),
                'total_projects' => Project::count(),
                'active_projects' => Project::where('status', 'active')->count(),
                'github_projects' => Project::whereNotNull('github_url')->count(),
                'pending_reports' => ContentReport::where('status', 'pending')->count(),
                ...$metrics->taskCounts(),
            ],
            'activity' => $activity,
            'plans' => Subscription::planCounts(),
            'recent_users' => User::latest()->orderByDesc('id')->limit(5)->get(['id', 'name', 'username', 'status', 'created_at']),
            'recent_projects' => Project::with('leader:id,name')->latest()->orderByDesc('id')->limit(5)
                ->get(['id', 'name', 'created_by', 'status', 'created_at']),
        ]);
    }
}
