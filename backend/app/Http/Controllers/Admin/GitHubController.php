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
        $repository = $project->github_url ? GitHubActivity::repository($project->github_url) : null;
        if (! $repository) {
            return response()->json(['state' => 'unconfigured', 'message' => 'Add a public GitHub repository URL in the project settings.']);
        }

        return response()->json($activity->forRepository(...$repository));
    }
}
