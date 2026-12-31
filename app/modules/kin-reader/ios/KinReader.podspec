Pod::Spec.new do |s|
  s.name           = 'KinReader'
  s.version        = '1.0.0'
  s.summary        = 'Reads the words in a photo on the iPhone itself.'
  s.author         = 'Bolaji'
  s.homepage       = 'https://kinmi.me'
  s.license        = { :type => 'Proprietary' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision'

  s.source_files = '**/*.{h,m,swift}'
end
