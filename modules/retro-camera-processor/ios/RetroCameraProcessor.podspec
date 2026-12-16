Pod::Spec.new do |s|
  s.name           = 'RetroCameraProcessor'
  s.version        = '1.0.0'
  s.summary        = 'Local vintage camera processing for Snack Hub VidCap.'
  s.description    = 'Applies a period camera color treatment and exports video at 15 frames per second.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'CoreImage', 'CoreVideo', 'Metal', 'UIKit'
  s.source_files = '**/*.{h,m,mm,swift,metal}'
  s.swift_version = '5.9'
end
