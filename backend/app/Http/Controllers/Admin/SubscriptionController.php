<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SubscriptionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['status' => ['nullable', Rule::in(['active', 'cancelled', 'expired'])]]);
        $grants = Subscription::with(['plan:id,code,name', 'user:id,name,username']);
        match ($filters['status'] ?? null) {
            'active' => $grants->current(),
            'cancelled' => $grants->whereNotNull('cancelled_at'),
            'expired' => $grants->whereNull('cancelled_at')->where('ends_at', '<=', now()),
            default => null,
        };

        return response()->json([
            'counts' => Subscription::planCounts(),
            'plans' => SubscriptionPlan::orderBy('id')->get(['code', 'name']),
            'grants' => $grants->latest()->orderByDesc('id')->paginate(20),
        ]);
    }

    public function store(Request $request, User $user): JsonResponse
    {
        $data = $request->validate(['ends_on' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:today']]);
        $grant = DB::transaction(function () use ($request, $user, $data) {
            $account = User::lockForUpdate()->findOrFail($user->id);
            if ($account->role !== 'user' || $account->status !== 'active') {
                throw ValidationException::withMessages(['plan' => 'Premium can be assigned to an active regular account.']);
            }
            if ($account->subscriptions()->current()->exists()) {
                throw ValidationException::withMessages(['plan' => 'This account already has Premium access.']);
            }
            $plan = SubscriptionPlan::where('code', 'premium')->sole();

            return $account->subscriptions()->create([
                'subscription_plan_id' => $plan->id,
                'granted_by' => $request->user()->id,
                'starts_at' => now(),
                'ends_at' => isset($data['ends_on']) ? CarbonImmutable::parse($data['ends_on'])->addDay()->startOfDay() : null,
            ])->load('plan');
        });

        return response()->json(['subscription' => $grant], 201);
    }

    public function cancel(User $user): JsonResponse
    {
        $grant = DB::transaction(function () use ($user) {
            $account = User::lockForUpdate()->findOrFail($user->id);
            $subscription = $account->subscriptions()->current()->firstOrFail();
            $subscription->update(['cancelled_at' => now()]);

            return $subscription->load('plan');
        });

        return response()->json(['subscription' => $grant]);
    }
}
