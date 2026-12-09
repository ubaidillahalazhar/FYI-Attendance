<?php

use Illuminate\Support\Facades\Route;

// React SPA (resources/js). No client-side router yet, so one route is enough.
Route::view('/', 'app');
