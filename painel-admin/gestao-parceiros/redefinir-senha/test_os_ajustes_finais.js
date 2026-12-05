const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'css/redefinir-senha.css'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'js/redefinir-senha.js'), 'utf8');
const emailTpl = fs.readFileSync(path.join(dir, 'template-email-recuperacao.html'), 'utf8');

console.log('=== TESTE DE VALIDAÇÃO: OS AJUSTES FINAIS DA RECUPERAÇÃO DE SENHA ===');

// 1. Mensagem de sucesso começa oculta e CSS blinda [hidden]
assert.ok(html.includes('id="reset-success-box"'), 'Elemento reset-success-box deve existir');
assert.ok(html.includes('id="reset-success-box" class="gp-alert gp-alert-info gp-reset-alert" role="status" hidden'), 'reset-success-box deve ter atributo hidden na marcação');
assert.ok(css.includes('[hidden] {\n  display: none !important;\n}'), 'CSS deve blindar [hidden] com display: none !important');
assert.ok(css.includes('.gp-reset-alert[hidden] {\n  display: none !important;\n}'), 'CSS deve blindar .gp-reset-alert[hidden] com display: none !important');
console.log('✓ 1. Mensagem de sucesso possui atributo hidden e CSS garante display: none !important');

// 2. Remoção do segundo link azul duplicado e preservação do botão único
assert.ok(!html.includes('gp-reset-footer'), 'Link azul duplicado em gp-reset-footer deve estar removido');
assert.ok(!html.includes('<footer class="gp-reset-footer">'), 'Footer duplicado deve estar removido');

// Conta ocorrências de "Voltar ao login"
const matches = html.match(/Voltar ao login/g) || [];
console.log(`Ocorrências de "Voltar ao login" no HTML: ${matches.length}`);
// Deve haver exatamente 2: uma no box de link inválido (como botão ghost) e uma no box de sucesso (como botão primary)
assert.equal(matches.length, 2, 'Deve haver exatamente 1 botão no box de erro e 1 botão no box de sucesso, sem duplicata no footer');
console.log('✓ 2. Segundo link azul duplicado removido com sucesso; botão único preservado');

// 3. Verificação do código JS
assert.ok(js.includes('successBox.hidden = true;'), 'JS deve ocultar successBox explicitamente no início');
assert.ok(js.includes("successBox.style.display = 'none';"), 'JS deve forçar display: none em successBox no início');
assert.ok(js.includes("successBox.style.display = 'flex';"), 'JS deve exibir successBox somente após confirmação do Supabase');
console.log('✓ 3. JS inicializa successBox oculto e só exibe após confirmação de sucesso do Supabase');

// 4. Verificação do Template de E-mail
assert.ok(emailTpl.includes('{{ .ConfirmationURL }}'), 'Template deve conter variável oficial {{ .ConfirmationURL }}');
assert.ok(emailTpl.includes('ROTA LATINA'), 'Template deve conter identidade da Rota Latina');
assert.ok(emailTpl.includes('Gestão de Parceiros'), 'Template deve referenciar Gestão de Parceiros');
assert.ok(emailTpl.includes('Não solicitou esta alteração?'), 'Template deve conter orientação clara de segurança');
assert.ok(emailTpl.includes('Redefinir Minha Senha'), 'Template deve conter botão de recuperação');
console.log('✓ 4. Template de e-mail oficial com identidade visual Rota Latina e padrões seguros validado');

console.log('\n=== TODOS OS 4 TESTES FORAM APROVADOS COM SUCESSO ===');
