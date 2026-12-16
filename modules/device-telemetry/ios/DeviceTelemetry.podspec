Pod::Spec.new do |s|
  s.name           = 'DeviceTelemetry'
  s.version        = '1.0.0'
  s.summary        = 'Public iOS device telemetry for Snack Hub.'
  s.description    = 'Exposes ProcessInfo thermal state and processor information through Expo Modules.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
