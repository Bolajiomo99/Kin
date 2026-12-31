Pod::Spec.new do |s|
  s.name           = 'KinIos'
  s.version        = '1.0.0'
  s.summary        = "Kin's iPhone side: Siri shortcuts, contacts, texts and short recordings."
  s.author         = 'Bolaji'
  s.homepage       = 'https://kinmi.me'
  s.license        = { :type => 'Proprietary' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'Contacts', 'MessageUI'

  s.source_files = '**/*.{h,m,swift}'
end
