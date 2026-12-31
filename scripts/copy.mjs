import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const files=[
  "CHANGELOG.md",
  "scripts/batch.mjs",
  "src/batch/input.mjs",
  "src/batch/zip.mjs",
  "src/batch/limits.mjs",
  "src/batch/overview.mjs",
  "src/batch/runner.mjs",
  "references/batch.md",
  "tests/batch.test.mjs",
  "tests/batch-fixtures.mjs",
  "CONTRIBUTING.md",
  "src/batch/workbench.mjs",
  "src/version.mjs",
  "src/issues/project.mjs",
  "src/report/viewer.mjs",
  "src/intake/plan.mjs",
  "tests/request.test.mjs",
  "src/batch/schedule.mjs",
  "tests/schedule.test.mjs",
  "src/review/journal.mjs",
  "scripts/records.mjs",
  "tests/journal.test.mjs",
  "scripts/history.mjs",
  "src/retest/history.mjs",
  "scripts/close.mjs",
  "tests/history.test.mjs",
  "optional/web/package.json",
  "optional/web/package-lock.json",
  "examples/catalog.json",
  "src/rules/evaluate.mjs",
  "optional/web/capture.mjs",
  "src/rules/report.mjs",
  "scripts/rules.mjs",
  "tests/rules.test.mjs",
  "references/runtime.md",
  "src/rules/document.mjs",
  "scripts/spec.mjs",
  "examples/typography.md",
  "tests/document.test.mjs",
  "src/rules/brief.mjs",
  "src/rules/local.mjs",
  "scripts/local.mjs",
  "examples/brief.md",
  "tests/brief.test.mjs",
  "LICENSE",
  "scripts/present.mjs",
  "src/present/validate.mjs",
  "src/present/html.mjs",
  "examples/make-board.mjs",
  "references/observations.md",
  "tests/present.test.mjs",
  "scripts/review.mjs",
  "examples/make-decisions.mjs",
  "src/review/read.mjs",
  "src/review/plan.mjs",
  "src/review/replay.mjs",
  "src/review/output.mjs",
  "references/review-plan.md",
  "tests/review.test.mjs",
  "src/core/capsule.mjs",
  "src/core/context.mjs",
  "src/core/questions.mjs",
  "src/io/trace.mjs",
  "tests/assess.mjs",
  "tests/assess.test.mjs",
  "tests/context.test.mjs",
  "tests/complex.mjs",
  "README.md",
  "SECURITY.md",
  "SKILL.md",
  "THIRD_PARTY_NOTICES.md",
  "examples/make-demo.mjs",
  "package-lock.json",
  "package.json",
  "profiles/default-v1.json",
  "references/report.md",
  "references/report.schema.json",
  "references/review.md",
  "references/task.schema.json",
  "references/tasks.md",
  "scripts/copy.mjs",
  "scripts/run.mjs",
  "src/adapters/ocr.mjs",
  "src/core/aggregate.mjs",
  "src/core/analyze.mjs",
  "src/core/compare.mjs",
  "src/core/match.mjs",
  "src/core/measure.mjs",
  "src/core/regions.mjs",
  "src/core/retest.mjs",
  "src/io/artifacts.mjs",
  "src/io/png.mjs",
  "src/io/task.mjs",
  "src/report/html.mjs",
  "tests/analyze.test.mjs",
  "tests/compare.test.mjs",
  "tests/contract.test.mjs",
  "tests/edge.test.mjs",
  "tests/guard.mjs",
  "tests/inspect.mjs",
  "tests/samples.mjs",
  "tests/score.mjs",
  "tests/shapes.test.mjs",
  "tests/verify.mjs"
];
const source=fs.realpathSync(fileURLToPath(new URL('../',import.meta.url)));
try{
  if(process.argv.length!==3)throw Error();
  let dir=fs.realpathSync(process.argv[2]);
  for(const name of ['.agents','skills']){
    dir=path.join(dir,name);
    if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700});
    if(!fs.lstatSync(dir).isDirectory())throw Error();
  }
  const dest=path.join(dir,'ux-check');
  for(const name of files){
    const src=path.join(source,name);
    if(fs.realpathSync(src)!==src||!fs.lstatSync(src).isFile()||fs.lstatSync(src).nlink!==1)throw Error();
  }
  fs.mkdirSync(dest,{mode:0o700});
  for(const name of files){
    const target=path.join(dest,name);
    fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
    fs.copyFileSync(path.join(source,name),target,fs.constants.COPYFILE_EXCL);
  }
  console.log(JSON.stringify({files:files.length,installed:'.agents/skills/ux-check'}));
}catch{console.error('需要空的项目级安装位置及完整白名单，拒绝覆盖或链接');process.exitCode=2}
