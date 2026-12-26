const fs = require('fs');
const path = require('path');
const xcode = require('xcode');
const { withXcodeProject } = require('expo/config-plugins');

const IDS = {
  projectRef: 'CE0000000000000000000001',
  productGroup: 'CE0000000000000000000002',
  productProxy: 'CE0000000000000000000003',
  productRef: 'CE0000000000000000000004',
  targetProxy: 'CE0000000000000000000005',
  targetDependency: 'CE0000000000000000000006',
  embedPhase: 'CE0000000000000000000007',
  embedBuildFile: 'CE0000000000000000000008',
};

function ensureSection(project, name) {
  project.hash.project.objects[name] ??= {};
  return project.hash.project.objects[name];
}

function addCommented(section, id, comment, value) {
  section[id] = value;
  section[`${id}_comment`] = comment;
}

function pushUnique(list, value, predicate) {
  if (!list.some(predicate)) list.push(value);
}

function readWatchProduct(projectRoot) {
  const watchProjectPath = path.join(projectRoot, 'SnackHubWatch', 'SnackHubWatch.xcodeproj', 'project.pbxproj');
  if (!fs.existsSync(watchProjectPath)) {
    throw new Error(`No se encontró el proyecto de Panes CE en ${watchProjectPath}`);
  }

  const watchProject = xcode.project(watchProjectPath);
  watchProject.parseSync();
  const targets = watchProject.pbxNativeTargetSection();
  const targetId = Object.keys(targets).find((key) => !key.endsWith('_comment') && targets[key].name === 'SnackHubWatch');
  if (!targetId) throw new Error('No se encontró el target SnackHubWatch de Panes CE.');

  const target = targets[targetId];
  return {
    targetId,
    targetName: target.name,
    productId: target.productReference,
    productName: target.productReference_comment || 'Panes CE.app',
  };
}

function applyPanesCEWatchProject(project, projectRoot, platformProjectRoot) {
  const watch = readWatchProduct(projectRoot);
  const watchProjectName = 'SnackHubWatch.xcodeproj';
  const watchProjectPath = path.relative(platformProjectRoot, path.join(projectRoot, 'SnackHubWatch', watchProjectName));
  const rootProject = project.getFirstProject();
  const iosTarget = project.getFirstTarget();

  const fileReferences = ensureSection(project, 'PBXFileReference');
  addCommented(fileReferences, IDS.projectRef, watchProjectName, {
    isa: 'PBXFileReference',
    lastKnownFileType: 'wrapper.pb-project',
    name: watchProjectName,
    path: `"${watchProjectPath}"`,
    sourceTree: '"<group>"',
  });

  const groups = ensureSection(project, 'PBXGroup');
  addCommented(groups, IDS.productGroup, 'Products', {
    isa: 'PBXGroup',
    children: [{ value: IDS.productRef, comment: watch.productName }],
    name: 'Products',
    sourceTree: '"<group>"',
  });
  const mainGroup = groups[rootProject.firstProject.mainGroup];
  pushUnique(
    mainGroup.children,
    { value: IDS.projectRef, comment: watchProjectName },
    (item) => item.value === IDS.projectRef || item.comment === watchProjectName
  );

  const containerProxies = ensureSection(project, 'PBXContainerItemProxy');
  addCommented(containerProxies, IDS.productProxy, 'PBXContainerItemProxy', {
    isa: 'PBXContainerItemProxy',
    containerPortal: IDS.projectRef,
    containerPortal_comment: watchProjectName,
    proxyType: 2,
    remoteGlobalIDString: watch.productId,
    remoteInfo: '"Panes CE"',
  });
  addCommented(containerProxies, IDS.targetProxy, 'PBXContainerItemProxy', {
    isa: 'PBXContainerItemProxy',
    containerPortal: IDS.projectRef,
    containerPortal_comment: watchProjectName,
    proxyType: 1,
    remoteGlobalIDString: watch.targetId,
    remoteInfo: watch.targetName,
  });

  const referenceProxies = ensureSection(project, 'PBXReferenceProxy');
  addCommented(referenceProxies, IDS.productRef, watch.productName, {
    isa: 'PBXReferenceProxy',
    fileType: 'wrapper.application',
    path: `"${watch.productName}"`,
    remoteRef: IDS.productProxy,
    remoteRef_comment: 'PBXContainerItemProxy',
    sourceTree: 'BUILT_PRODUCTS_DIR',
  });

  rootProject.firstProject.projectReferences ??= [];
  pushUnique(
    rootProject.firstProject.projectReferences,
    {
      ProductGroup: IDS.productGroup,
      ProductGroup_comment: 'Products',
      ProjectRef: IDS.projectRef,
      ProjectRef_comment: watchProjectName,
    },
    (item) => item.ProjectRef === IDS.projectRef || item.ProjectRef_comment === watchProjectName
  );

  const dependencies = ensureSection(project, 'PBXTargetDependency');
  addCommented(dependencies, IDS.targetDependency, watch.targetName, {
    isa: 'PBXTargetDependency',
    name: watch.targetName,
    targetProxy: IDS.targetProxy,
    targetProxy_comment: 'PBXContainerItemProxy',
  });
  pushUnique(
    iosTarget.firstTarget.dependencies,
    { value: IDS.targetDependency, comment: watch.targetName },
    (item) => item.value === IDS.targetDependency || item.comment === watch.targetName
  );

  const buildFiles = ensureSection(project, 'PBXBuildFile');
  addCommented(buildFiles, IDS.embedBuildFile, `${watch.productName} in Embed Watch Content`, {
    isa: 'PBXBuildFile',
    fileRef: IDS.productRef,
    fileRef_comment: watch.productName,
    settings: { ATTRIBUTES: ['RemoveHeadersOnCopy'] },
  });

  const copyPhases = ensureSection(project, 'PBXCopyFilesBuildPhase');
  addCommented(copyPhases, IDS.embedPhase, 'Embed Watch Content', {
    isa: 'PBXCopyFilesBuildPhase',
    buildActionMask: 2147483647,
    dstPath: '"$(CONTENTS_FOLDER_PATH)/Watch"',
    dstSubfolderSpec: 16,
    files: [{ value: IDS.embedBuildFile, comment: `${watch.productName} in Embed Watch Content` }],
    name: '"Embed Watch Content"',
    runOnlyForDeploymentPostprocessing: 0,
  });
  pushUnique(
    iosTarget.firstTarget.buildPhases,
    { value: IDS.embedPhase, comment: 'Embed Watch Content' },
    (item) => item.value === IDS.embedPhase || item.comment === 'Embed Watch Content'
  );

  return project;
}

function withPanesCEWatch(config) {
  return withXcodeProject(config, (result) => {
    applyPanesCEWatchProject(
      result.modResults,
      result.modRequest.projectRoot,
      result.modRequest.platformProjectRoot
    );
    return result;
  });
}

module.exports = withPanesCEWatch;
module.exports.applyPanesCEWatchProject = applyPanesCEWatchProject;
