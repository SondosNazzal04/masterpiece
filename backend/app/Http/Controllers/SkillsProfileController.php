<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SkillsProfileController extends Controller
{
    public function show(Request $request, User $user): JsonResponse
    {
        $viewer = $request->user();
        abort_unless($viewer->is($user) || $viewer->projects()
            ->whereHas('members', fn ($query) => $query->whereKey($user->id))->exists(), 404);

        return $this->profile($user);
    }

    public function update(Request $request): JsonResponse
    {
        $profile = $request->validate([
            'skills' => ['present', 'array', 'list', 'max:100'],
            'skills.*' => ['required', 'string', 'max:80', 'distinct:ignore_case'],
            'projects' => ['present', 'array', 'list', 'max:100'],
            'projects.*' => ['required', 'array:name,url,contribution'],
            'projects.*.name' => ['required', 'string', 'max:150'],
            'projects.*.url' => ['nullable', 'url:http,https', 'max:2048'],
            'projects.*.contribution' => ['nullable', 'string', 'max:1500'],
        ]);

        $user = $request->user();
        $user->skills_profile = $profile;
        $user->save();

        return $this->profile($user);
    }

    private function profile(User $user): JsonResponse
    {
        return response()->json([
            'name' => $user->name,
            ...($user->skills_profile ?? ['skills' => [], 'projects' => []]),
        ])->header('Cache-Control', 'private, no-store');
    }
}
