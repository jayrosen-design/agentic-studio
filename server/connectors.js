// Every place tasks and pull requests can come from. To add one, write a client with me, places,
// issues and describe (pulls and changes if it holds code), list it here, give its field a pattern
// in PLACES in studio.js, and add its form to LINKS in public/connect.js.
import { azure, cleanOrg } from './azure.js';
import { github } from './github.js';
import { cleanHost, gitlab } from './gitlab.js';
import { cleanSite, jira } from './jira.js';
import { linear } from './linear.js';
import { trello } from './trello.js';

const said = (v) => String(v ?? '').replace(/["\s]/g, '');
// field is where a project keeps its place in that tool. clean turns the typed form into what is stored.
export const CONNECTORS = {
  jira: { name: 'Jira', field: 'jira', open: jira, clean: (a) => ({ site: cleanSite(a.site), email: said(a.email), token: said(a.token) }) },
  github: { name: 'GitHub', field: 'repo', open: github, clean: (a) => ({ token: said(a.token) }) },
  gitlab: { name: 'GitLab', field: 'gitlab', open: gitlab, clean: (a) => ({ host: cleanHost(a.host), token: said(a.token) }) },
  azure: { name: 'Azure DevOps', field: 'azure', open: azure, clean: (a) => ({ org: cleanOrg(a.org), token: said(a.token) }) },
  linear: { name: 'Linear', field: 'linear', open: linear, clean: (a) => ({ token: said(a.token) }) },
  trello: { name: 'Trello', field: 'trello', open: trello, clean: (a) => ({ key: said(a.key), token: said(a.token) }) },
};
