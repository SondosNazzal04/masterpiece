<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Subscription extends Model
{
    protected $fillable = ['subscription_plan_id', 'granted_by', 'starts_at', 'ends_at', 'cancelled_at'];

    protected $appends = ['status'];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'cancelled_at' => 'datetime'];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scopeCurrent(Builder $query): Builder
    {
        $asOf = now();

        return $query->where('starts_at', '<=', $asOf)->whereNull('cancelled_at')
            ->where(fn ($dates) => $dates->whereNull('ends_at')->orWhere('ends_at', '>', $asOf));
    }

    public function getStatusAttribute(): string
    {
        return match (true) {
            $this->cancelled_at !== null => 'cancelled',
            $this->ends_at?->isPast() === true => 'expired',
            $this->starts_at->isFuture() => 'scheduled',
            default => 'active',
        };
    }

    public static function planCounts(): array
    {
        $accounts = User::where('role', 'user');
        $total = (clone $accounts)->count();
        $premium = $accounts->whereHas('subscriptions', fn ($query) => $query->current())->count();

        return ['free_users' => $total - $premium, 'premium_users' => $premium];
    }
}
