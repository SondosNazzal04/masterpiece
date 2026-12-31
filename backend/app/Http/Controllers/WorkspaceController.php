<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkspaceController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $user,
            'github' => $user->githubIssueSetup(),
            'projects' => $user->role === 'admin' ? [] : $user->projects,
        ])->header('Cache-Control', 'private, no-store');
    }
}
