// PM is an object used in the postman scripts, we're faking it here juussstt enough
// to get by with only the functionality needed for these scripts.
    
import deepEqual from 'deep-eql';

export class PM {
    constructor() {
        this.environment = new Map();
        this.collectionVariables = this.environment; // postman has two distinct things here but we only really want to use one
        this.response = new Response();
        this.testCounter = 0; // tests that passed
        this.keepGoing = false; // record failures instead of throwing?
        this.failures = []; // { testName, reason }, only used by keepGoing
    }

    test(testName, testFunc) {
        let pm = this;
        try {
            testFunc();
            this.testCounter++;
        } catch(err) {
            if (!this.keepGoing) {
                throw err;
            }
            this.failures.push({ testName, reason: err.message });
        }
    }
    
    expect(obj) {
        return new Expectation(obj);
    }
}

// part of the pm objects used to evaluate responses and run tests
class Response {
    
    get to() { return this; }
    get have() { return this; }

    json() { return this.jsonData; }

    status(expectedStatusValue) {
        if (expectedStatusValue !== this.actualStatusValue) {
            throw new Error(`expected status value of ${expectedStatusValue} but found ${this.actualStatusValue} instead`);
        }
    }
}

function formatWithType(value) {
    if (value === null || value === undefined) return String(value);
    const text = typeof value === 'string' ? JSON.stringify(value) : String(value);
    return `${text} (${typeof value})`;
}

// a very (very) slim set of Expectations; ideally this should use expect or jest or
// some sort of actual library, but for now this is what I have time for.
class Expectation {
    constructor(actual) {
        this.actual = actual;
        this.isNegative = false;
    }
    
    // helper that prints "not", or doesn't, depending. crude hack.
    printNot() {
        return this.isNegative ? " not" : "";
    }

    get to() { return this; }
    get have() { return this; }
    get be() { return this; }

    
    get not() {
        this.isNegative = !this.isNegative;
        return this;
    }

    // is actual empty or not?
    get empty() {
        let success = this.considerNegative(this.isEmpty());
        if (!success) {
            throw new Error(`expected to be${this.isNegative ? " not" : ""} empty, but was ${JSON.stringify(this.actual)}`);
        }
    }
    
    // are these strictly equal? (yes we should be using a real library for this ... TODO)
    equal(expected) {
        let success = this.considerNegative(this.actual === expected);
        if (!success) {
            const format = typeof this.actual === typeof expected ? String : formatWithType;
            throw new Error(`expected${this.printNot()} to be equal, ${format(this.actual)} vs. ${format(expected)}`);
        }
    }
    
    // "deep equal"
    eql(expected) {
        let success = this.considerNegative(deepEqual(this.actual, expected));
        if (!success) {
            throw new Error(`expected${this.printNot()} to be deeply equal, ${JSON.stringify(this.actual)} vs. ${JSON.stringify(expected)}`);
        }
    }
    
    property(propertyName) {
        if (this.actual === null || this.actual === undefined) {
            if (!this.isNegative) {
                throw new Error(`expected to${this.isNegative ? " not" : ""} have property ${propertyName}`)
            }
        } else {
            let success = this.considerNegative(this.actual.hasOwnProperty(propertyName));
            if (!success) {
                throw new Error(`expected to${this.isNegative ? " not" : ""} have property ${propertyName}`)
            }
        }
    }

    type(typeName) {
        if (this.actual === null || this.actual === undefined) {
            throw new Error(`expected to${this.printNot()} have type ${typeName}, but value is null/undefined`);
        }
        let success = this.considerNegative(typeof(this.actual) === typeName);
        if (!success) {
            throw new Error(`expected${this.printNot()} to be of type ${typeName}, but it is ${typeof(this.actual)}`);
        }
    }

    //-------- helpers
    
    // examine b and do the right thing if its suppose
    // to be positive or negative
    considerNegative(b) {
        if (this.isNegative) {
            return b === false;
        }
        return b === true;
    }
    
    // nothing at all, or a string/array/object with nothing in it.
    // numbers and booleans are values, so they're never empty.
    isEmpty() {
        if (this.actual === null || this.actual === undefined) {
            return true;
        }
        if (typeof(this.actual) === 'string' || typeof(this.actual) === 'object') {
            return Object.keys(this.actual).length === 0;
        }
        return false;
    }
}