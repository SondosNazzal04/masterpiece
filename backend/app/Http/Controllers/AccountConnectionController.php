<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AccountConnectionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'connections' => $request->user()->connections()->where('users.status', 'active')
                ->orderBy('users.name')->get(['users.id', 'users.name', 'users.username'])->makeHidden('pivot'),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['identifier' => ['required', 'string', 'max:255']]);
        $user = $request->user();
        $accounts = User::matchesActiveIdentifier($data['identifier'])->limit(2)->get(['id', 'name', 'username']);
        if ($accounts->count() !== 1 || $accounts->first()->is($user)) {
            throw ValidationException::withMessages(['identifier' => 'Enter the email or username of another active TeamFlow account.']);
        }

        $connection = $accounts->sole();
        DB::table('user_connections')->insertOrIgnore(['user_id' => $user->id, 'connection_id' => $connection->id]);

        return response()->json(['connection' => $connection]);
    }

    public function destroy(Request $request, int $connection): JsonResponse
    {
        $request->user()->connections()->detach($connection);

        return response()->json(['removed_id' => $connection]);
    }
}
