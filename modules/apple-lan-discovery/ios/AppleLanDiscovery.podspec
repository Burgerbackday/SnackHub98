Pod::Spec.new do |s|
  s.name           = 'AppleLanDiscovery'
  s.version        = '1.0.0'
  s.summary        = 'Bonjour discovery for Panes98 Network Neighborhood.'
  s.description    = 'Discovers Apple devices and Panes98 Plus! hosts on the local network.'
  s.author         = 'Panes98'
  s.homepage       = 'https://expo.dev'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Network'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
