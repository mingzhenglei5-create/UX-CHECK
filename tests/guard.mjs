import net from 'node:net';
import dgram from 'node:dgram';
import dns from 'node:dns';
import {syncBuiltinESMExports} from 'node:module';
// Test interception, not an OS firewall.
function deny(){process.stderr.write('network attempt');process.exit(91)}
net.Socket.prototype.connect=net.Server.prototype.listen=deny;
dgram.createSocket=dns.lookup=globalThis.fetch=deny;
syncBuiltinESMExports();
