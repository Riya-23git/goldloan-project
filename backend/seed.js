// seed.js for goldloan database
// Run with: node seed.js
// Install dependency: npm install mysql2 prompt

const mysql = require('mysql2/promise');
const readline = require('readline');

// Database configuration - UPDATE THESE VALUES
const DB_CONFIG = {
    host: '127.0.0.1',
    user: 'root',           // Your MySQL username
    password: 'root',           // Your MySQL password
    database: 'goldloan',
    port: 3306,
    multipleStatements: true
};

// Create readline interface for user input
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

// ============ SEED DATA ============

const TENANTS = [
    {
        tenant_id: 1,
        tenant_code: 'SVL001',
        tenant_name: 'muthoot',
        tenant_domain: '.com',
        tenant_app_name: 'SRI VELAVAN',
        tenant_app_logo: 'Uploads/tenant_1/Logo/logo_1774346276869.jpg',
        tenant_app_font: 'Arial',
        tenant_app_themes: '{"background":"#021f05","primary":"#e9a220","secondary":"#060606","tertiary":"#edeeef"}',
        otp: 0,
        otp_type: 'sms',
        interest_schemes: '{"schemes":[{"name":"MONTHLY SCHEME A","scheme_type":"day","tiers":[{"duration_min":1,"duration_max":30,"interest_rate":12},{"duration_min":31,"duration_max":60,"interest_rate":14},{"duration_min":61,"duration_max":90,"interest_rate":16},{"duration_min":91,"duration_max":120,"interest_rate":18},{"duration_min":121,"duration_max":180,"interest_rate":24}]},{"name":"YEARLY SCHEME A","scheme_type":"year","tiers":[{"duration_min":1,"duration_max":1,"interest_rate":17}]},{"name":"YEARLY SCHEME B","scheme_type":"year","tiers":[{"duration_min":1,"duration_max":1,"interest_rate":21}]},{"name":"TEST WITH DAILY","scheme_type":"day","tiers":[{"duration_min":1,"duration_max":30,"interest_rate":12},{"duration_min":31,"duration_max":60,"interest_rate":14},{"duration_min":61,"duration_max":90,"interest_rate":17},{"duration_min":91,"duration_max":180,"interest_rate":20},{"duration_min":181,"duration_max":270,"interest_rate":25}]},{"name":"SCHEMA A6","scheme_type":"day","tiers":[{"duration_min":1,"duration_max":30,"interest_rate":33}]},{"name":"SCHEME A6","scheme_type":"month","tiers":[{"duration_min":1,"duration_max":90,"interest_rate":30}]}]}',
        payment_type: 'EMI,BP,BPM',
        created_at: '2025-10-13 11:50:03',
        created_by: 'SYSTEM',
        updated_at: '2026-04-09 18:30:00',
        updated_by: 'Admin@123',
        is_active: 1,
        timezone: 'Asia/Calcutta',
        last_interest_run: '2026-04-10',
        head_branch: 1
    }
];

const BRANCHES = [
    {
        branch_id: 1,
        tenant_id: 1,
        branch_name: 'THENI',
        branch_code: 'BR0001',
        address: '135,Forest road 4th street',
        city: 'Theni',
        state: 'Tamil Nadu',
        pincode: '625531',
        created_at: '2025-12-03 12:00:19',
        created_by: 'Test1@',
        email: 'brancha@gmail.com',
        phone: '7708197859',
        updated_at: '2026-03-31 18:38:57',
        updated_by: 'Admin@123'
    }
];

const STATUS_TYPES = [
    { status_type_id: 1, status_type: 'gold_type', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03', updated_by: null, updated_at: null },
    { status_type_id: 2, status_type: 'nominee_relation', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03', updated_by: null, updated_at: null },
    { status_type_id: 3, status_type: 'referral_by', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03', updated_by: null, updated_at: '2025-11-04 11:03:54' },
    { status_type_id: 4, status_type: 'payment_mode', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03', updated_by: null, updated_at: null }
];

const STATUS_TYPE_SUBS = [
    // tenant_id: 1, status_type_id: 1 (gold_type)
    { status_type_sub_id: 1, tenant_id: 1, status_type_id: 1, status_type_sub: 'Necklace', status_type_sub_ref: 'NECKLACE', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 2, tenant_id: 1, status_type_id: 1, status_type_sub: 'Ring', status_type_sub_ref: 'RING', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 3, tenant_id: 1, status_type_id: 1, status_type_sub: 'Bangle', status_type_sub_ref: 'BANGLE', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 4, tenant_id: 1, status_type_id: 1, status_type_sub: 'Chain', status_type_sub_ref: 'CHAIN', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 19, tenant_id: 1, status_type_id: 1, status_type_sub: 'Necklace', status_type_sub_ref: 'NECKLACE', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 20, tenant_id: 1, status_type_id: 1, status_type_sub: 'Ring', status_type_sub_ref: 'RING', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 21, tenant_id: 1, status_type_id: 1, status_type_sub: 'Bangle', status_type_sub_ref: 'BANGLE', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 22, tenant_id: 1, status_type_id: 1, status_type_sub: 'Chain', status_type_sub_ref: 'CHAIN', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 37, tenant_id: 1, status_type_id: 1, status_type_sub: 'BRACELET', status_type_sub_ref: 'BRACELET', created_by: 'test', created_at: '2025-10-21 10:52:18' },
    { status_type_sub_id: 40, tenant_id: 1, status_type_id: 1, status_type_sub: 'JEWELLERY', status_type_sub_ref: 'JEWELLER', created_by: 'test', created_at: '2025-12-01 12:13:23' },
    
    // tenant_id: 1, status_type_id: 2 (nominee_relation)
    { status_type_sub_id: 5, tenant_id: 1, status_type_id: 2, status_type_sub: 'Father', status_type_sub_ref: 'FATHER', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 6, tenant_id: 1, status_type_id: 2, status_type_sub: 'Mother', status_type_sub_ref: 'MOTHER', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 7, tenant_id: 1, status_type_id: 2, status_type_sub: 'Spouse', status_type_sub_ref: 'SPOUSE', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 8, tenant_id: 1, status_type_id: 2, status_type_sub: 'Brother', status_type_sub_ref: 'BROTHER', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 9, tenant_id: 1, status_type_id: 2, status_type_sub: 'Sister', status_type_sub_ref: 'SISTER', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 23, tenant_id: 1, status_type_id: 2, status_type_sub: 'Father', status_type_sub_ref: 'FATHER', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 24, tenant_id: 1, status_type_id: 2, status_type_sub: 'Mother', status_type_sub_ref: 'MOTHER', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 25, tenant_id: 1, status_type_id: 2, status_type_sub: 'Spouse', status_type_sub_ref: 'SPOUSE', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 26, tenant_id: 1, status_type_id: 2, status_type_sub: 'Brother', status_type_sub_ref: 'BROTHER', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 27, tenant_id: 1, status_type_id: 2, status_type_sub: 'Sister', status_type_sub_ref: 'SISTER', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 38, tenant_id: 1, status_type_id: 2, status_type_sub: 'FRIEND', status_type_sub_ref: 'FRIEND', created_by: 'test', created_at: '2025-10-21 11:14:21' },
    { status_type_sub_id: 41, tenant_id: 1, status_type_id: 2, status_type_sub: 'FRIENDS', status_type_sub_ref: 'FRIENDS', created_by: 'test', created_at: '2025-12-01 12:13:41' },
    { status_type_sub_id: 43, tenant_id: 1, status_type_id: 2, status_type_sub: 'SS', status_type_sub_ref: 'SS', created_by: 'test', created_at: '2025-12-01 12:17:08' },
    
    // tenant_id: 1, status_type_id: 3 (referral_by)
    { status_type_sub_id: 10, tenant_id: 1, status_type_id: 3, status_type_sub: 'Friend', status_type_sub_ref: 'FRIEND', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 11, tenant_id: 1, status_type_id: 3, status_type_sub: 'Relative', status_type_sub_ref: 'RELATIVE', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 12, tenant_id: 1, status_type_id: 3, status_type_sub: 'Advertisement', status_type_sub_ref: 'ADVT', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 13, tenant_id: 1, status_type_id: 3, status_type_sub: 'Agent', status_type_sub_ref: 'AGENT', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 29, tenant_id: 1, status_type_id: 3, status_type_sub: 'Relative', status_type_sub_ref: 'RELATIVE', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 30, tenant_id: 1, status_type_id: 3, status_type_sub: 'Advertisement', status_type_sub_ref: 'ADVT', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 31, tenant_id: 1, status_type_id: 3, status_type_sub: 'Agent', status_type_sub_ref: 'AGENT', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 39, tenant_id: 1, status_type_id: 3, status_type_sub: 'BRO', status_type_sub_ref: 'BRO', created_by: 'test', created_at: '2025-12-01 07:33:13' },
    { status_type_sub_id: 42, tenant_id: 1, status_type_id: 3, status_type_sub: 'OFFICER', status_type_sub_ref: 'OFFICER', created_by: 'test', created_at: '2025-12-01 12:13:51' },
    
    // tenant_id: 1, status_type_id: 4 (payment_mode)
    { status_type_sub_id: 14, tenant_id: 1, status_type_id: 4, status_type_sub: 'Cash', status_type_sub_ref: 'CASH', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 15, tenant_id: 1, status_type_id: 4, status_type_sub: 'Cheque', status_type_sub_ref: 'CHEQUE', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 16, tenant_id: 1, status_type_id: 4, status_type_sub: 'Bank Transfer', status_type_sub_ref: 'BANK_TRANSFER', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 17, tenant_id: 1, status_type_id: 4, status_type_sub: 'UPI', status_type_sub_ref: 'UPI', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 18, tenant_id: 1, status_type_id: 4, status_type_sub: 'Card Payment', status_type_sub_ref: 'CARD', created_by: 'ADMIN', created_at: '2025-10-13 11:50:03' },
    { status_type_sub_id: 32, tenant_id: 1, status_type_id: 4, status_type_sub: 'Cash', status_type_sub_ref: 'CASH', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 33, tenant_id: 1, status_type_id: 4, status_type_sub: 'Cheque', status_type_sub_ref: 'CHEQUE', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 34, tenant_id: 1, status_type_id: 4, status_type_sub: 'Bank Transfer', status_type_sub_ref: 'BANK_TRANSFER', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 35, tenant_id: 1, status_type_id: 4, status_type_sub: 'UPI', status_type_sub_ref: 'UPI', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' },
    { status_type_sub_id: 36, tenant_id: 1, status_type_id: 4, status_type_sub: 'Card Payment', status_type_sub_ref: 'CARD', created_by: 'ADMIN', created_at: '2025-10-15 08:54:44' }
];

const GROUP_DETAILS = [
    { groupcode: 1, tenant_id: 1, group_name: 'DIRECT EXPENSES', nature_of_group: '', primary_group: 'EXPENSE', created_by: 'ADMIN@123', updated_by: null, created_at: '2026-02-18 12:57:00', updated_at: '2026-02-25 06:14:00' },
    { groupcode: 2, tenant_id: 1, group_name: 'DIRECT INCOMES', nature_of_group: '', primary_group: 'INCOME', created_by: 'ADMIN@123', updated_by: 'Admin@123', created_at: '2026-02-18 12:57:44', updated_at: '2026-02-20 17:33:02' },
    { groupcode: 3, tenant_id: 1, group_name: 'PURCHASE', nature_of_group: '', primary_group: 'EXPENSE', created_by: 'ADMIN@123', updated_by: 'Admin@123', created_at: '2026-02-18 12:59:56', updated_at: '2026-02-25 06:14:03' },
    { groupcode: 4, tenant_id: 1, group_name: 'INDIRECT EXPENSES', nature_of_group: '', primary_group: 'EXPENSE', created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 17:34:32', updated_at: '2026-02-25 06:14:06' },
    { groupcode: 5, tenant_id: 1, group_name: 'SALEACCOUNT', nature_of_group: '', primary_group: 'INCOME', created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 17:35:20', updated_at: '2026-02-24 12:41:33' },
    { groupcode: 6, tenant_id: 1, group_name: 'SUNDR DEBITORS', nature_of_group: 'CURRENT ASSETS', primary_group: 'ASSETS', created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 17:35:59', updated_at: '2026-02-24 12:41:35' },
    { groupcode: 7, tenant_id: 1, group_name: 'CASH', nature_of_group: 'CURRENT ASSETS', primary_group: 'ASSETS', created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 17:36:20', updated_at: '2026-02-24 12:41:41' }
];

const LEDGER_DETAILS = [
    { ledgercode: 1, tenant_id: 1, ledger_name: 'LOANAMOUNT', groupcode: 1, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 18:21:44', updated_at: null },
    { ledgercode: 2, tenant_id: 1, ledger_name: 'INTEREST', groupcode: 2, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 18:21:55', updated_at: null },
    { ledgercode: 3, tenant_id: 1, ledger_name: 'OVERDUE', groupcode: 2, created_by: 'Admin@123', updated_by: 'Admin@123', created_at: '2026-02-20 18:22:08', updated_at: '2026-02-26 07:27:05' },
    { ledgercode: 4, tenant_id: 1, ledger_name: 'DOCUMENTCHARGES', groupcode: 2, created_by: 'Admin@123', updated_by: 'Admin@123', created_at: '2026-02-20 18:22:29', updated_at: '2026-02-26 06:22:16' },
    { ledgercode: 5, tenant_id: 1, ledger_name: 'OTHERS', groupcode: 2, created_by: 'Admin@123', updated_by: 'Admin@123', created_at: '2026-02-20 18:22:38', updated_at: '2026-02-26 06:24:20' },
    { ledgercode: 6, tenant_id: 1, ledger_name: 'PRINCIPLE', groupcode: 2, created_by: 'Admin@123', updated_by: 'Admin@123', created_at: '2026-02-20 18:35:46', updated_at: '2026-02-26 06:22:52' },
    { ledgercode: 7, tenant_id: 1, ledger_name: 'SALARY', groupcode: 1, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-26 05:08:06', updated_at: null },
    { ledgercode: 8, tenant_id: 1, ledger_name: 'MISC', groupcode: 1, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-26 08:49:42', updated_at: null },
    { ledgercode: 9, tenant_id: 1, ledger_name: 'PETROL', groupcode: 1, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-27 07:59:55', updated_at: null }
];

const VOUCHER_TYPES = [
    { voucher_type_code: 1, tenant_id: 1, voucher_type: 'LOAN', voucher_number: 2, created_by: 'ADMIN@123', updated_by: 'Admin@123', created_at: '2026-02-18 13:23:48', updated_at: '2026-02-20 17:43:18' },
    { voucher_type_code: 2, tenant_id: 1, voucher_type: 'PAYMENT', voucher_number: 2, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-20 14:03:19', updated_at: null },
    { voucher_type_code: 3, tenant_id: 1, voucher_type: 'EMPLOYEE', voucher_number: 1, created_by: 'Admin@123', updated_by: null, created_at: '2026-02-26 05:08:45', updated_at: null }
];

// Base user data (keycloak_id and username will be prompted)
const USER_BASE = {
    user_id: 1,
    tenant_id: 1,
    first_name: 'VIJAY',
    last_name: 'N',
    email: null,
    phone_number: '7708197852',
    password_hash: 'U2FsdGVkX19DALKN5iWVFUWFdUGvLkCLvnv+L3hWi5o=',
    created_at: '2025-12-03 18:15:07',
    created_by: 'DEV',
    updated_by: null,
    updated_at: '2026-05-07 07:21:19',
    user_photo: null,
    id_card_photo: null,
    aadhaar_number: null,
    address: null,
    district: null,
    state: null,
    country: null,
    pincode: null,
    last_login: '2026-04-25 07:14:09',
    role: 'DEV',
    status: 'A',
    city: null,
    failed_attempt_count: 4,
    account_locked: 0,
    branch_id: null
};

const USER_BRANCH = {
    tenant_id: 1,
    branch_id: 1,
    user_id: 1,
    created_by: 'admin',
    created_at: '2025-12-05 13:19:24',
    update_by: 'admin',
    updated_at: '2026-03-19 13:39:52'
};

// Helper function to build INSERT IGNORE queries
function buildInsertIgnoreQuery(table, data, idColumn) {
    if (!data.length) return '';
    
    const columns = Object.keys(data[0]);
    const values = data.map(row => 
        `(${columns.map(col => {
            let val = row[col];
            if (val === null || val === undefined) return 'NULL';
            if (typeof val === 'string') return `'${val.replace(/'/g, "\\'")}'`;
            return val;
        }).join(', ')})`
    ).join(',\n');
    
    return `INSERT IGNORE INTO ${table} (${columns.join(', ')}) VALUES\n${values};`;
}

async function seed() {
    let connection;
    
    try {
        console.log('========================================');
        console.log('Goldloan Database Seeder');
        console.log('========================================\n');
        
        // Get user input for keycloak_id and username
        console.log('Please enter the following details for the ADMIN user:\n');
        const keycloakId = await question('  Keycloak ID (UUID format, e.g., a165054a-7f82-4278-b94d-ff76b3048cfb): ');
        const username = await question('  Username (e.g., Admin@123): ');
        
        if (!keycloakId || !username) {
            console.error('\n❌ Error: Both Keycloak ID and Username are required!');
            process.exit(1);
        }
        
        // Build user object with provided values
        const USERS = [{
            ...USER_BASE,
            keycloak_id: keycloakId,
            username: username
        }];
        
        console.log('\nConnecting to database...');
        connection = await mysql.createConnection(DB_CONFIG);
        
        console.log('Starting seed process...\n');
        
        // Check if data already exists
        const [tenantExists] = await connection.execute('SELECT COUNT(*) as count FROM tenant WHERE tenant_id = 1');
        const [branchExists] = await connection.execute('SELECT COUNT(*) as count FROM branch WHERE branch_id = 1');
        const [userExists] = await connection.execute('SELECT COUNT(*) as count FROM user WHERE user_id = 1');
        
        // Seed tenant
        if (tenantExists[0].count === 0) {
            console.log('Seeding tenant...');
            const query = buildInsertIgnoreQuery('tenant', TENANTS, 'tenant_id');
            await connection.execute(query);
            console.log('✓ Tenant seeded successfully');
        } else {
            console.log('⚠ Tenant already exists, skipping...');
        }
        
        // Seed branch
        if (branchExists[0].count === 0) {
            console.log('\nSeeding branch...');
            const query = buildInsertIgnoreQuery('branch', BRANCHES, 'branch_id');
            await connection.execute(query);
            console.log('✓ Branch seeded successfully');
        } else {
            console.log('\n⚠ Branch already exists, skipping...');
        }
        
        // Seed statustype
        console.log('\nSeeding statustype...');
        const statusTypeQuery = buildInsertIgnoreQuery('statustype', STATUS_TYPES, 'status_type_id');
        await connection.execute(statusTypeQuery);
        console.log(`✓ ${STATUS_TYPES.length} status types seeded successfully`);
        
        // Seed statustypesub
        console.log('\nSeeding statustypesub...');
        const batchSize = 30;
        let insertedCount = 0;
        for (let i = 0; i < STATUS_TYPE_SUBS.length; i += batchSize) {
            const batch = STATUS_TYPE_SUBS.slice(i, i + batchSize);
            const query = buildInsertIgnoreQuery('statustypesub', batch, 'status_type_sub_id');
            await connection.execute(query);
            insertedCount += batch.length;
        }
        console.log(`✓ ${insertedCount} status type sub-entries seeded successfully`);
        
        // Seed group_details
        console.log('\nSeeding group_details...');
        const groupQuery = buildInsertIgnoreQuery('group_details', GROUP_DETAILS, 'groupcode');
        await connection.execute(groupQuery);
        console.log(`✓ ${GROUP_DETAILS.length} group details seeded successfully`);
        
        // Seed ledger_details
        console.log('\nSeeding ledger_details...');
        const ledgerQuery = buildInsertIgnoreQuery('ledger_details', LEDGER_DETAILS, 'ledgercode');
        await connection.execute(ledgerQuery);
        console.log(`✓ ${LEDGER_DETAILS.length} ledger details seeded successfully`);
        
        // Seed voucher_types
        console.log('\nSeeding voucher_types...');
        const voucherQuery = buildInsertIgnoreQuery('voucher_types', VOUCHER_TYPES, 'voucher_type_code');
        await connection.execute(voucherQuery);
        console.log(`✓ ${VOUCHER_TYPES.length} voucher types seeded successfully`);
        
        // Seed user
        if (userExists[0].count === 0) {
            console.log('\nSeeding user...');
            const userQuery = buildInsertIgnoreQuery('user', USERS, 'user_id');
            await connection.execute(userQuery);
            console.log('✓ User seeded successfully');
            
            // Seed user_branch
            console.log('\nSeeding user_branch...');
            const userBranchQuery = buildInsertIgnoreQuery('user_branch', [USER_BRANCH], null);
            await connection.execute(userBranchQuery);
            console.log('✓ User branch mapping seeded successfully');
        } else {
            console.log('\n⚠ User already exists, skipping...');
        }
        
        console.log('\n========================================');
        console.log('Seed completed successfully!');
        console.log('========================================');
        console.log(`- Tenant: ${TENANTS.length} record`);
        console.log(`- Branch: ${BRANCHES.length} record`);
        console.log(`- StatusType: ${STATUS_TYPES.length} records`);
        console.log(`- StatusTypeSub: ${STATUS_TYPE_SUBS.length} records`);
        console.log(`- GroupDetails: ${GROUP_DETAILS.length} records`);
        console.log(`- LedgerDetails: ${LEDGER_DETAILS.length} records`);
        console.log(`- VoucherTypes: ${VOUCHER_TYPES.length} records`);
        console.log(`- User: 1 record (${username})`);
        console.log(`- UserBranch: 1 record`);
        
    } catch (error) {
        console.error('\n❌ Error during seeding:', error.message);
        if (error.code === 'ER_NOT_SUPPORTED_AUTH_MODE') {
            console.error('\nMySQL authentication issue. Try updating your password plugin:');
            console.error('ALTER USER \'root\'@\'localhost\' IDENTIFIED WITH mysql_native_password BY \'your_password\';');
        } else if (error.code === 'ECONNREFUSED') {
            console.error('\nCannot connect to MySQL. Make sure MySQL is running and credentials are correct.');
        }
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
        }
        rl.close();
    }
}

// Run the seed function
seed();