Pod::Spec.new do |s|
  s.name           = 'AppleMusicRemote'
  s.version        = '1.0.0'
  s.summary        = 'Basic Apple Music system-player remote for Snack Hub.'
  s.description    = 'Controls the public iOS system music player without MusicKit catalog access.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MediaPlayer', 'UIKit'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
