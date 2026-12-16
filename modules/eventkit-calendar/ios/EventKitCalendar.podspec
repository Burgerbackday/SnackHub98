Pod::Spec.new do |s|
  s.name           = 'EventKitCalendar'
  s.version        = '1.0.0'
  s.summary        = 'EventKit calendar bridge for Snack Hub.'
  s.description    = 'Reads, creates and removes calendar events selected in the Windows 98 Date/Time applet.'
  s.author         = 'Snack Hub'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'EventKit'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
