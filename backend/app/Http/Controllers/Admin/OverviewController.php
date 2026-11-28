<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\User;
use App\Services\ProjectHealthMetrics;
use Illuminate\Http\JsonResponse;

class OverviewController extends Controller
{
    public function __invoke(ProjectHealthMetrics $metrics): JsonResponse
    {
        return response()->json([
            'stats' => [
                'total_users' => User::count(),
                'active_users' => User::where('status', 'active')->count(),
                'total_projects' => Project::count(),
                ...$metrics->taskCounts(),
            ],
            'recent_users' => User::latest()->orderByDesc('id')->limit(5)->get(['id', 'name', 'email', 'status', 'created_at']),
            'recent_projects' => Project::with('leader:id,name')->latest()->orderByDesc('id')->limit(5)
                ->get(['id', 'name', 'created_by', 'status', 'created_at']),
        ]);
    }
}
