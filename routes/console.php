<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('attendance:finalize-daily')
    ->dailyAt('23:55')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping();

// Finalisasi susulan untuk shift malam hari kerja sebelumnya (yang berakhir esok pagi)
Schedule::call(function () {
    Artisan::call('attendance:finalize-daily', [
        '--date' => now('Asia/Jakarta')->subDay()->toDateString(),
    ]);
})
    ->name('attendance:finalize-previous-day')
    ->dailyAt('12:00')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping();