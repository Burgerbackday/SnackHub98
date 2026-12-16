Pod::Spec.new do |s|
  s.name           = 'AppleWatchBridge'
  s.version        = '1.0.0'
  s.summary        = 'Snack Hub Apple Watch message bridge'
  s.description    = 'Connects the Snack Hub watch app to the Expo application.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://example.invalid/snack-hub'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.{h,m,mm,swift}'
  s.frameworks     = 'WatchConnectivity'
end
