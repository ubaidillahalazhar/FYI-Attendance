<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GeofenceZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class GeofenceZoneController extends Controller
{
    /**
     * List geofence zones.
     * - HR: semua zona (aktif & nonaktif), mendukung filter ?group=office|driver dan ?active_only=1.
     * - Peserta (non-HR): otomatis dibatasi ke zona aktif sesuai grup karyawannya.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user && ! $user->can('hr')) {
            return $this->mine($request);
        }

        $query = GeofenceZone::query()
            ->orderByRaw("CASE WHEN zone_group = 'office' THEN 0 ELSE 1 END")
            ->orderBy('id');

        $group = $request->string('group')->trim()->lower()->toString();
        if (in_array($group, ['office', 'driver'], true)) {
            $query->forGroup($group);
        }

        if ($request->boolean('active_only')) {
            $query->active();
        }

        $zones = $query->get()
            ->map(fn (GeofenceZone $zone) => $this->formatZone($zone))
            ->values();

        return response()->json([
            'data' => $zones,
        ]);
    }

    /**
     * List active geofence zones allowed for the authenticated employee.
     */
    public function mine(Request $request): JsonResponse
    {
        $employee = $request->user()?->employee;

        if (! $employee) {
            return response()->json([
                'data' => [],
                'zone_group' => null,
            ]);
        }

        $zones = $employee->allowedGeofenceZones()
            ->map(fn (GeofenceZone $zone) => $this->formatZone($zone))
            ->values();

        return response()->json([
            'data' => $zones,
            'zone_group' => $employee->geofenceGroup(),
        ]);
    }

    /**
     * Create a new geofence zone (HR only).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['nullable', 'string', 'max:100', 'regex:/^[a-z0-9-]+$/', 'unique:geofence_zones,code'],
            'name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'zone_group' => ['required', 'string', Rule::in(['office', 'driver'])],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'radius_meters' => ['required', 'integer', 'min:10', 'max:10000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $code = isset($validated['code']) ? trim($validated['code']) : '';
        if ($code === '') {
            $code = $this->generateUniqueCode($validated['zone_group'], $validated['name']);
        }

        $zone = GeofenceZone::create([
            'code' => $code,
            'name' => trim($validated['name']),
            'address' => isset($validated['address']) && trim($validated['address']) !== ''
                ? trim($validated['address'])
                : null,
            'zone_group' => $validated['zone_group'],
            'latitude' => round((float) $validated['latitude'], 7),
            'longitude' => round((float) $validated['longitude'], 7),
            'radius_meters' => (int) $validated['radius_meters'],
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        return response()->json([
            'message' => 'Zona geofence berhasil ditambahkan.',
            'data' => $this->formatZone($zone),
        ], 201);
    }

    /**
     * Update an existing geofence zone (HR only).
     */
    public function update(Request $request, GeofenceZone $geofenceZone): JsonResponse
    {
        $validated = $request->validate([
            'code' => [
                'sometimes',
                'string',
                'max:100',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('geofence_zones', 'code')->ignore($geofenceZone->id),
            ],
            'name' => ['sometimes', 'string', 'max:255'],
            'address' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'zone_group' => ['sometimes', 'string', Rule::in(['office', 'driver'])],
            'latitude' => ['sometimes', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'numeric', 'between:-180,180'],
            'radius_meters' => ['sometimes', 'integer', 'min:10', 'max:10000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if ($validated === []) {
            return response()->json([
                'message' => 'Tidak ada perubahan data zona geofence.',
                'data' => $this->formatZone($geofenceZone),
            ]);
        }

        if (array_key_exists('code', $validated)) {
            $validated['code'] = trim($validated['code']);
        }
        if (array_key_exists('name', $validated)) {
            $validated['name'] = trim($validated['name']);
        }
        if (array_key_exists('address', $validated)) {
            $trimmedAddress = $validated['address'] !== null ? trim($validated['address']) : '';
            $validated['address'] = $trimmedAddress !== '' ? $trimmedAddress : null;
        }
        if (array_key_exists('latitude', $validated)) {
            $validated['latitude'] = round((float) $validated['latitude'], 7);
        }
        if (array_key_exists('longitude', $validated)) {
            $validated['longitude'] = round((float) $validated['longitude'], 7);
        }
        if (array_key_exists('radius_meters', $validated)) {
            $validated['radius_meters'] = (int) $validated['radius_meters'];
        }
        if (array_key_exists('is_active', $validated)) {
            $validated['is_active'] = (bool) $validated['is_active'];
        }

        $geofenceZone->fill($validated);
        $geofenceZone->save();

        return response()->json([
            'message' => 'Zona geofence berhasil diperbarui.',
            'data' => $this->formatZone($geofenceZone->fresh()),
        ]);
    }

    /**
     * Format zone payload consistently for HR management and Employee geofence checks.
     */
    private function formatZone(GeofenceZone $zone): array
    {
        $lat = (float) $zone->latitude;
        $lng = (float) $zone->longitude;

        return [
            'id' => $zone->id,
            'code' => $zone->code,
            'name' => $zone->name,
            'address' => $zone->address,
            'zone_group' => $zone->zone_group,
            'latitude' => $lat,
            'longitude' => $lng,
            'radius_meters' => (int) $zone->radius_meters,
            'is_active' => (bool) $zone->is_active,
            'google_maps_url' => "https://www.google.com/maps?q={$lat},{$lng}",
            'updated_at' => $zone->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Build a unique slug code when HR creates a zone without manually setting code.
     */
    private function generateUniqueCode(string $group, string $name): string
    {
        $base = Str::slug("{$group}-{$name}");
        if ($base === '') {
            $base = Str::slug($group) ?: 'zone';
        }
        $base = substr($base, 0, 90);

        $candidate = $base;
        $suffix = 2;
        while (GeofenceZone::where('code', $candidate)->exists()) {
            $candidate = "{$base}-{$suffix}";
            $suffix++;
        }

        return $candidate;
    }
}