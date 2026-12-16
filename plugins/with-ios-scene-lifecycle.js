const path = require('path');
const { IOSConfig, withAppDelegate, withXcodeProject } = require('expo/config-plugins');

module.exports = function withIosSceneLifecycle(config) {
  config = withAppDelegate(config, (result) => {
    if (result.modResults.language !== 'swift') {
      throw new Error('with-ios-scene-lifecycle requiere un AppDelegate de Swift.');
    }

    let source = result.modResults.contents;
    source = source.replace(
      'class AppDelegate: ExpoAppDelegate {',
      'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {'
    );

    source = source.replace(
      /\n#if os\(iOS\) \|\| os\(tvOS\)[\s\S]*?\n#endif\n/,
      '\n'
    );

    result.modResults.contents = source;
    return result;
  });

  return withXcodeProject(config, (result) => {
    const project = result.modResults;
    const platformRoot = result.modRequest.platformProjectRoot;
    const modelFiles = [
      'Qwen3VL-2B-Instruct-Q4_K_M.gguf',
      'mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf',
      'qwen2.5-3b-instruct-q4_k_m.gguf',
    ];

    IOSConfig.XcodeUtils.ensureGroupRecursively(project, 'Resources');
    modelFiles.forEach((modelFile) => {
      const modelPath = path.join(result.modRequest.projectRoot, 'assets/models', modelFile);
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: path.relative(platformRoot, modelPath),
        groupName: 'Resources',
        project,
        isBuildFile: true,
        verbose: true,
      });
    });
    return result;
  });
};
