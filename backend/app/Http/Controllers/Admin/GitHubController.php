<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Services\GitHubActivity;
use Illuminate\Http\JsonResponse;

class GitHubController extends Controller
{
    public function __invoke(Project $project, GitHubActivity $activity): JsonResponse
    {
        return response()->json($activity->forUrl($project->github_url));
    }
}
