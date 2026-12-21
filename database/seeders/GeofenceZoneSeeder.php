<?php

namespace Database\Seeders;

use App\Models\GeofenceZone;
use Illuminate\Database\Seeder;
use RuntimeException;

class GeofenceZoneSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $officeLat = config('geofence.office_lat');
        $officeLng = config('geofence.office_lng');

        // Sesuaikan key radius dengan isi config/geofence.php Anda bila berbeda
        $rawRadius = config('geofence.radius_meters');
        if ($rawRadius === null) {
            $rawRadius = config('geofence.office_radius');
        }
        $officeRadius = (int) ($rawRadius ?? 100);
        if ($officeRadius <= 0) {
            $officeRadius = 100;
        }

        if (! is_numeric($officeLat)) {
            throw new RuntimeException('config("geofence.office_lat") belum terbaca. Pastikan .env sudah diisi dan jalankan php artisan config:clear.');
        }
        if (! is_numeric($officeLng)) {
            throw new RuntimeException('config("geofence.office_lng") belum terbaca. Pastikan .env sudah diisi dan jalankan php artisan config:clear.');
        }

        $zones = [
            [
                'code' => 'office-main',
                'name' => 'PT Yahata Fastener Indonesia',
                'address' => null,
                'zone_group' => 'office',
                'latitude' => (float) $officeLat,
                'longitude' => (float) $officeLng,
                'radius_meters' => $officeRadius,
                'is_active' => true,
            ],
            [
                'code' => 'driver-orange-county',
                'name' => 'Orange County Lippo Cikarang',
                'address' => 'Jl. Orange County Boulevard, Cibatu, Cikarang Sel., Kabupaten Bekasi, Jawa Barat 17532',
                'zone_group' => 'driver',
                'latitude' => -6.3303161,
                'longitude' => 107.1645954,
                'radius_meters' => 150,
                'is_active' => true,
            ],
            [
                'code' => 'driver-crown-court',
                'name' => 'Apartemen Crown Court Executive Condominium',
                'address' => 'Jl. Pajajaran, Cibatu, Cikarang Sel., Kabupaten Bekasi, Jawa Barat 17530',
                'zone_group' => 'driver',
                'latitude' => -6.3296626,
                'longitude' => 107.1347426,
                'radius_meters' => 150,
                'is_active' => true,
            ],
        ];

        foreach ($zones as $zone) {
            $code = $zone['code'];
            unset($zone['code']);

            if (! is_numeric($zone['latitude'])) {
                throw new RuntimeException("Koordinat latitude untuk zona '{$code}' belum diisi. Salin angka desimal dari Google Maps terlebih dahulu.");
            }
            if (! is_numeric($zone['longitude'])) {
                throw new RuntimeException("Koordinat longitude untuk zona '{$code}' belum diisi. Salin angka desimal dari Google Maps terlebih dahulu.");
            }

            GeofenceZone::updateOrCreate(
                ['code' => $code],
                $zone
            );
        }
    }
}