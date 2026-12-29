import { createVM, sandbox } from './vm.js'

test('timeout test', async ()=> {
        let vm = createVM();
        console.log("start");
        let x = `console.log('feeling sleepy'); sleep(500); console.log('finished sleeping');`;
        await vm.run(x);
        console.log("done.")
});

test('eql compares response objects with script literals inside the vm', () => {
    sandbox.pm.response.jsonData = { list: [1, { a: 'b' }] };
    const run = (expected) => createVM().run(`pm.expect(pm.response.json()).to.eql(${expected});`);

    run("{ list: [1, { a: 'b' }] }");
    expect(() => run("{ list: [1, { a: 'c' }] }")).toThrow();
});
