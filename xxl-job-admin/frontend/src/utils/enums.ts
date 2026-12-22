export const SCHEDULE_TYPES = ['NONE', 'CRON', 'FIX_RATE'] as const;
export const MISFIRE_STRATEGIES = ['DO_NOTHING', 'FIRE_ONCE_NOW'] as const;
export const ROUTE_STRATEGIES = [
  'FIRST',
  'LAST',
  'ROUND',
  'RANDOM',
  'CONSISTENT_HASH',
  'LEAST_FREQUENTLY_USED',
  'LEAST_RECENTLY_USED',
  'FAILOVER',
  'BUSYOVER',
  'SHARDING_BROADCAST',
] as const;
export const BLOCK_STRATEGIES = ['SERIAL_EXECUTION', 'DISCARD_LATER', 'COVER_EARLY'] as const;
export const GLUE_TYPES = [
  'BEAN',
  'GLUE_GROOVY',
  'GLUE_SHELL',
  'GLUE_PYTHON',
  'GLUE_PYTHON2',
  'GLUE_NODEJS',
  'GLUE_POWERSHELL',
  'GLUE_PHP',
] as const;

export function getMonacoLanguageForGlue(glueType?: string | null): string {
  switch (glueType) {
    case 'GLUE_GROOVY':
      return 'java';
    case 'GLUE_SHELL':
      return 'shell';
    case 'GLUE_PYTHON':
    case 'GLUE_PYTHON2':
      return 'python';
    case 'GLUE_NODEJS':
      return 'javascript';
    case 'GLUE_POWERSHELL':
      return 'powershell';
    case 'GLUE_PHP':
      return 'php';
    default:
      return 'plaintext';
  }
}

export function getGlueTemplate(glueType: string): string {
  switch (glueType) {
    case 'GLUE_GROOVY':
      return `package com.xxl.job.service.handler;

import com.xxl.job.core.context.XxlJobHelper;
import com.xxl.job.core.handler.IJobHandler;

public class DemoGlueJobHandler extends IJobHandler {

    @Override
    public void execute() throws Exception {
        XxlJobHelper.log("XXL-JOB, Hello World.");
    }

}
`;
    case 'GLUE_SHELL':
      return `#!/bin/bash
echo "xxl-job: hello shell"
echo "script location: $0"
echo "param: $1"
echo "shard index: $2"
echo "shard total: $3"
echo "Good bye!"
exit 0
`;
    case 'GLUE_PYTHON':
      return `#!/usr/bin/python3
# -*- coding: UTF-8 -*-
import time
print("xxl-job: hello python3")
time.sleep(1)
print("Good bye!")
`;
    case 'GLUE_PYTHON2':
      return `#!/usr/bin/python
# -*- coding: UTF-8 -*-
import time
print "xxl-job: hello python2"
time.sleep(1)
print "Good bye!"
`;
    case 'GLUE_NODEJS':
      return `#!/usr/bin/env node
console.log("xxl-job: hello nodejs");
process.exit(0);
`;
    case 'GLUE_POWERSHELL':
      return `Write-Host "xxl-job: hello powershell"
Write-Host "Good bye!"
exit 0
`;
    case 'GLUE_PHP':
      return `<?php
echo "xxl-job: hello php\\n";
echo "Good bye!\\n";
exit(0);
?>
`;
    default:
      return '';
  }
}
