// The Main file for this project.
// Uses Commander to parse command lines and figure out what to do.
// Basic usage: given a postman .json file, parse out only the bits
// we actually used in CS 261 and execute them, recording passes and fails.

import axios from 'axios';
import { describeRequestError } from './request-error.js';
import http from 'http';

// file system work with promises
import fs from 'fs/promises';

import { substituteString, convertHeaders } from './variables.js';

import { createVM, sandbox } from './vm.js';

import { countTests, calculateScore } from './results.js';


// chalk prints pretty colors for console
import chalk from 'chalk';
chalk.level = 1; // keep it simple
// helper functions
const log = console.log;
const error = chalk.redBright;
const warning = chalk.yellow;
const success = chalk.greenBright;

// commander does our command-line interface
import {Command} from 'commander';
const program = new Command();
let verboseMode = false;
let addressOverride = undefined;
let httpsOverride = false;
let portOverride = undefined;
let keepGoing = false;
let pointsAvailable = undefined;

// when we're not stopping for failures, don't let one stuck request hang the whole run
const KEEP_GOING_TIMEOUT_MS = 10000;

async function getVersion() {
    try {
        const packageJSON = JSON.parse(await fs.readFile('./package.json'));
        return packageJSON.version;
    } catch(e) {
        console.log(`Failed to read packageJSON: ${e}`);
        return "error";
    }
}


program
    .name('putter')
    .version(await getVersion())
    .description('run unit tests for CS261 assignments');

program
    .command('run')
    .argument('<string>', 'file to run')
    .option('--verbose', 'verbose output')
    .option('--address <value>', 'override URL address')
    .option('--port <value>', 'override URL port')
    .option('--https', 'use https')
    .option('--keep-going', 'run every test instead of stopping at the first failure, then show totals')
    .option('--points <value>', 'with --keep-going: scale the total to a score out of this many points')
    .action((filename, options) => {
        verboseMode = options.verbose;
        if (verboseMode) {
            log(error("VERBOSE MODE!"));
        }
        if (options.address) {
            addressOverride = options.address;
            log(error(`Overriding Address to be ${addressOverride}`));
        }
        httpsOverride = options.https;
        if (httpsOverride) {
            log(error("Forcing HTTPS instead of HTTP"));
        }
        portOverride = options.port;
        if (portOverride) {
            log(error(`Forcing Port ${portOverride} instead of default`));
        }
        keepGoing = options.keepGoing === true;
        sandbox.pm.keepGoing = keepGoing;
        if (options.points !== undefined) {
            pointsAvailable = Number(options.points);
            if (!keepGoing || !(pointsAvailable > 0)) {
                log(error("--points needs a number above 0, and only works with --keep-going"));
                process.exit(1);
            }
        }
        log(`processing ${filename}`);
        fs.readFile(filename)
            .then(async data => {
                let postObj;
                try {
                    postObj = JSON.parse(data);
                } catch(err) {
                    log(error(`Could not parse "${filename}" as JSON.`));
                    log("Start your assignment separately and give putter the Postman collection JSON file.");
                    log("For assignment 2, try the following command.");
                    log("  node putter run examples/CS261_Assignment2_Postman.json");
                    if (verboseMode) {
                        log(error(err.stack));
                    } else {
                        log("Use --verbose to see the JSON error.");
                    }
                    process.exit(1);
                }
                log(`Loaded file ${chalk.green(postObj.info.name)}`);
                await doRun(postObj);
            })
            .catch(err => {
                log(error(`Failed to process input file: ${err}\n${err.stack}`));
                process.exit(1);
            });
    });

// given a postman json object, run all the tests in it
async function doRun(postObj) {
    loadVariables(postObj);
    
    for(let folderIdx=0; folderIdx < postObj.item.length; folderIdx++) {
        let folder = postObj.item[folderIdx]; 
        log(`Folder: ${folder.name}`);

        for(let itemIdx = 0; itemIdx < folder.item.length; itemIdx++) {
            let item = folder.item[itemIdx];
            process.stdout.write(`\tItem: ${item.name}...`);

            if (keepGoing) {
                await runItemKeepGoing(folder, item);
                continue;
            }
            
            await doPreRequestEvent(folder, item);
            
            let response = await doRequest(folder, item);
            
            await evaluateTests(folder, item, response);
            log(success("passed!"));
        } 
    }
    if (keepGoing) {
        printTotals();
        return;
    }
    // if we're here, we were successful!
    log(success(`Test run successful! Ran ${sandbox.pm.testCounter} tests.`));
}

// run one item, recording its failures instead of quitting.
// Every test the item declares ends up as either passed or failed.
async function runItemKeepGoing(folder, item) {
    const pm = sandbox.pm;
    const failuresBefore = pm.failures.length;
    const finishedBefore = pm.testCounter + failuresBefore;

    let problem = undefined;
    try {
        await doPreRequestEvent(folder, item);
        let response = await doRequest(folder, item);
        await evaluateTests(folder, item, response);
    } catch(err) {
        problem = err.message;
    }

    // the request failed or the script crashed: whatever didn't run counts as failed
    const declared = countTests(item);
    const finished = pm.testCounter + pm.failures.length - finishedBefore;
    for (let i = finished; i < declared; i++) {
        pm.failures.push({ testName: `test ${i + 1} of ${declared} did not run`, reason: problem ?? "script ended early" });
    }

    const failures = pm.failures.slice(failuresBefore);
    if (failures.length === 0) {
        log(success("passed!"));
        return;
    }
    log(error(`${failures.length} of ${declared} failed!`));
    failures.forEach(f => log(error(`\t\t${f.testName}: ${f.reason}`)));
}

function printTotals() {
    const passed = sandbox.pm.testCounter;
    const failed = sandbox.pm.failures.length;
    const total = passed + failed;
    const color = failed === 0 ? success : error;
    log(color(`Passed ${passed} of ${total} tests, ${failed} failed.`));
    if (pointsAvailable !== undefined) {
        log(color(`Score: ${calculateScore(passed, total, pointsAvailable)} / ${pointsAvailable}`));
    }
    if (failed > 0) {
        process.exitCode = 1;
    }
}

// process the 'variable' section, loading some values
// into our sandbox global space
function loadVariables(postObj) {
    log("Loading Variables...");
    for(let i = 0; i < postObj.variable.length; i++) {
        let kv = postObj.variable[i];
        if (verboseMode) {
            console.log(chalk.blue(JSON.stringify(kv)));
        }
        sandbox.pm.environment.set(kv.key, kv.value);
    }

    // TODO overrides from command line options here
    if (addressOverride) {
        log(`Setting {{address}} to ${addressOverride}`);
        sandbox.pm.environment.set("address", addressOverride);
    }
    if (portOverride) {
        log(`Setting port to ${portOverride}`);
        sandbox.pm.environment.set("port", portOverride);
    }
    
    log("Variables processed");
}

// execute all the 'prerequest' events found in this item
async function doPreRequestEvent(folder, item) {
    for (let i=0; i < item.event.length; i++) {
        let event = item.event[i];
        
        if (event.listen !== "prerequest") {
            // not the event type we're looking for
            continue;
        }
        let script = event.script.exec.join('\n');
        if (script.length > 0) {
            
            if (verboseMode) {
                log(warning("PreRequestEvent Script:"))
                log(warning(script));    
                log(warning("--------"));
                log(warning("about to run pre-request"));
            }
            
            // runs the event code:
            await createVM().run(script);

            if (verboseMode) {
                log(warning("done running pre-request"));
                printEnvironment();
            }
        } 
    }
}

function printEnvironment() {
    log(success("Status of Environment:"));
    sandbox.pm.environment.forEach((v, k) => {
        log(success(`${k} = ${v}`));
    })
    log(success("-==========-"));
}

// run an HTTP Request against a target, in a sandbox
// keep track of all the results for testing later!
async function doRequest(folder, item) {
    let req = item.request;
    // build url
    let url = req.url.raw;
    if (httpsOverride) {
        url = url.replace("http://", "https://")
    }
    url = substituteString(url, sandbox.pm.environment);
    if (verboseMode) {
        console.log(`request url is ${url}`);
    }
    // build post body?
    let body = {};
    if (req.body) {
        body = substituteString(req.body.raw, sandbox.pm.environment);
    }
    // populate headers
    let headers = convertHeaders(req.header);

    // execute and get response
    try {
        return await axios({
            method: req.method,
            url: url,
            data: body,
            headers: headers,
            validateStatus: (s) => {
                return s < 500; // 5xx errors will throw an error and bail on the whole thing
            },
            timeout: keepGoing ? KEEP_GOING_TIMEOUT_MS : 0,
            httpAgent: new http.Agent({ keepAlive: false })
        });
    } catch(err) {
        if (keepGoing) {
            throw err;
        }
        log(error(`${req.method} request to ${url} failed: ${describeRequestError(err)}`));
        process.exit(1);
    }
}

async function evaluateTests(folder, item, resp) {
    
    // fill in some values in our pm object so that the test script
    // can use them when evaluating its code
    sandbox.pm.response.actualStatusValue = resp.status;
    sandbox.pm.response.jsonData = resp.data;
    // so, this is sorta lame: some of the original postman scripts
    // convert json string to object explicitly, ..but axios already
    // does that. So, we give those scripts a json string, which will
    // be turned back into another object. /shrug
    // Basically, this is to avoid having to make ANY changes to the
    // original postman files, so that I can compare the results from
    // postman vs. this program without any changes.
    sandbox.responseBody = JSON.stringify(resp.data);

    for(let i=0; i < item.event.length; i++) {
        let event = item.event[i];
        if (event.listen !== "test") {
            continue;
        }
        let script = event.script.exec.join('\n');
        if (script.length > 0) {
            
            if (verboseMode) {
                console.log(chalk.cyan("Test Script:"))
                console.log(chalk.cyan(script));    
                console.log(chalk.cyan("--------"));
            }
            
            try {
                await createVM().run(script);
            } catch(err) {
                if (keepGoing) {
                    throw err;
                }
                printEnvironment();
                log(error(`Test "${folder.name} - ${item.name}": tests failed! Quitting!`));
                log(error(err));
                log(error(`Ran ${sandbox.pm.testCounter} tests, with errors`));
                process.exit(1);
            }
        }
    }
}

// execute
program.parse();