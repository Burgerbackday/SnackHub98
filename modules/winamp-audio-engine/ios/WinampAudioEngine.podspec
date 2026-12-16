Pod::Spec.new do |s|
  s.name           = 'WinampAudioEngine'
  s.version        = '1.0.0'
  s.summary        = 'Native high-quality audio engine and equalizer for Snack Hub Winamp.'
  s.description    = 'Plays local audio through AVAudioEngine with ten EQ bands, preamp, limiting, external output routing and PCM spectrum analysis.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'Accelerate'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
