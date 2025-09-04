// ==UserScript==
// @name         LINUX DO 授权记录器
// @name:zh-CN   LINUX DO 授权记录器
// @namespace    http://tampermonkey.net/
// @version      1.0.0
// @description  自动记录和管理 LINUX DO OAuth 授权信息，数据存储到 Supabase
// @description:zh-CN 自动记录和管理 LINUX DO OAuth 授权信息，数据存储到 Supabase
// @author       YourName
// @match        https://connect.linux.do/*
// @match        https://connect.linux.do/oauth2/authorize*
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        GM_notification
// @connect      ！！！修改为你自己的 Supabase URL！！！ 例如：xxxxxx.supabase.co
// @license      MIT
// ==/UserScript==

(function() {
    'use strict';

    // 配置
    const CONFIG = {
        SUPABASE_URL: 'https://xxxxxx.supabase.co', // ！！！修改为你自己的 Supabase URL！！！ 例如：xxxxxx.supabase.co
        SUPABASE_KEY: 'sb_publishable_xxxxxxx', // ！！！修改为你自己的 Supabase Key！！！
        TABLE_NAME: 'tracker'
    };

    class LinuxDOAuthTracker {
        constructor() {
            this.isTracking = false;
            this.init();
        }

        init() {
            this.detectPageAndInit();
            console.log('LINUX DO 授权记录器已启动');
        }

        detectPageAndInit() {
            const isOauthPage = window.location.href.includes('/oauth2/authorize');
            
            if (isOauthPage) {
                this.startTracking();
            } else {
                this.showAuthRecordsOnPage();
            }
        }

        startTracking() {
            if (this.isTracking) return;
            this.isTracking = true;

            this.setupAuthButtonListener();
            console.log('开始跟踪授权按钮');
        }

        setupAuthButtonListener() {
            const findAndSetupButtons = () => {
                const buttons = document.querySelectorAll('a[href*="oauth2/approve"], button, input[type="submit"]');
                
                console.log(`找到 ${buttons.length} 个按钮`);
                
                buttons.forEach((button, index) => {
                    if (button.dataset.authTrackerSetup) {
                        return;
                    }
                    
                    const buttonText = button.textContent?.toLowerCase() || '';
                    const buttonHref = button.href?.toLowerCase() || '';
                    
                    console.log(`按钮 ${index + 1}: 文本="${button.textContent}", href="${button.href}"`);
                    
                    const isAuthButton = buttonText.includes('允许') || 
                                        buttonText.includes('授权') || 
                                        buttonText.includes('同意') ||
                                        buttonHref.includes('oauth2/approve');
                    
                    if (isAuthButton) {
                        console.log('找到授权按钮，绑定事件监听器');
                        button.dataset.authTrackerSetup = 'true';
                        button.addEventListener('click', (e) => {
                            console.log('授权按钮被点击');
                            // 阻止默认行为，让我们有时间处理日志
                            e.preventDefault();
                            e.stopPropagation();
                            
                            const authData = this.extractAuthData();
                            if (authData) {
                                console.log('提取到认证数据: ' + JSON.stringify(authData));
                                this.saveToSupabase(authData).then(() => {
                                    console.log('保存完成，继续原始跳转');
                                    // 恢复原始点击行为
                                    if (button.tagName === 'A') {
                                        window.location.href = button.href;
                                    } else if (button.tagName === 'BUTTON' || button.tagName === 'INPUT') {
                                        button.click();
                                    }
                                }).catch((error) => {
                                    console.error('保存失败，但仍继续跳转: ' + error.message);
                                    // 即使保存失败也继续跳转
                                    if (button.tagName === 'A') {
                                        window.location.href = button.href;
                                    } else if (button.tagName === 'BUTTON' || button.tagName === 'INPUT') {
                                        button.click();
                                    }
                                });
                            } else {
                                console.error('未能提取认证数据');
                                // 如果无法提取数据，继续原始行为
                                if (button.tagName === 'A') {
                                    window.location.href = button.href;
                                } else if (button.tagName === 'BUTTON' || button.tagName === 'INPUT') {
                                    button.click();
                                }
                            }
                        });
                    }
                });
            };
            
            findAndSetupButtons();
            setInterval(findAndSetupButtons, 1000);
        }

        extractAuthData() {
            console.log('开始提取认证数据...');
            try {
                const targetInfo = this.extractTargetInfo();
                
                console.log('目标信息: ' + JSON.stringify(targetInfo));
                
                if (targetInfo) {
                    const authData = {
                        name: targetInfo.targetSystem || '未知系统',
                        url: targetInfo.targetWebsite || '',
                        description: targetInfo.description || '',
                        update_time: new Date().getTime()
                    };
                    console.log('认证数据提取成功: ' + JSON.stringify(authData));
                    return authData;
                } else {
                    console.error('认证数据提取失败: 目标信息缺失');
                    console.error('目标信息: ' + JSON.stringify(targetInfo));
                }
            } catch (error) {
                console.error('提取认证数据时发生错误: ' + error.message);
            }
            return null;
        }

        extractTargetInfo() {
            console.log('开始提取目标信息...');
            try {
                const infoElements = document.querySelectorAll('.bg-white p');
                console.log(`找到 ${infoElements.length} 个信息元素`);
                
                let targetSystem = '';
                let targetWebsite = '';
                let description = '';

                infoElements.forEach((element, index) => {
                    const text = element.textContent.trim();
                    console.log(`信息元素 ${index + 1}: ${text}`);
                    
                    if (text.includes('系统:')) {
                        targetSystem = text.replace('系统:', '').trim();
                        console.log('目标系统: ' + targetSystem);
                    } else if (text.includes('网站:')) {
                        const link = element.querySelector('a');
                        targetWebsite = link ? link.href : text.replace('网站:', '').trim();
                        console.log('目标网站: ' + targetWebsite);
                    } else if (text.includes('描述:')) {
                        description = text.replace('描述:', '').trim();
                        console.log('描述: ' + description);
                    }
                });

                const targetInfo = {
                    targetSystem,
                    targetWebsite,
                    description
                };
                
                console.log('目标信息提取成功: ' + JSON.stringify(targetInfo));
                return targetInfo;
            } catch (error) {
                console.error('提取目标信息时发生错误: ' + error.message);
                return null;
            }
        }

        saveToSupabase(authData) {
            return new Promise((resolve, reject) => {
                console.log('=== 开始保存数据到 Supabase ===');
                console.log('认证数据: ' + JSON.stringify(authData, null, 2));
                
                const url = `${CONFIG.SUPABASE_URL}/rest/v1/${CONFIG.TABLE_NAME}`;
                console.log('请求 URL: ' + url);
                
                const requestData = JSON.stringify(authData);
                console.log('请求数据: ' + requestData);
                
                const requestHeaders = {
                    'apikey': CONFIG.SUPABASE_KEY,
                    'Authorization': `Bearer ${CONFIG.SUPABASE_KEY}`,
                    'Content-Type': 'application/json',
                    'Prefer': 'return=minimal'
                };
                console.log('请求头: ' + JSON.stringify(requestHeaders, null, 2));
                
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: url,
                    headers: requestHeaders,
                    data: requestData,
                    onload: (response) => {
                        console.log('=== Supabase 响应 ===');
                        console.log('状态码: ' + response.status);
                        console.log('状态文本: ' + response.statusText);
                        console.log('响应头: ' + response.responseHeaders);
                        console.log('响应内容: ' + response.responseText);
                        
                        if (response.status >= 200 && response.status < 300) {
                            this.showNotification('授权记录已保存', 'success');
                            console.log('授权记录已保存到 Supabase: ' + JSON.stringify(authData));
                            resolve(response);
                        } else {
                            const errorMessage = `保存失败: ${response.status} ${response.statusText} - ${response.responseText}`;
                            this.showNotification(errorMessage, 'error');
                            console.error('保存失败: ' + errorMessage);
                            reject(new Error(errorMessage));
                        }
                    },
                    onerror: (error) => {
                        console.log('=== 网络错误 ===');
                        console.error('网络错误: ' + JSON.stringify(error));
                        const errorMessage = '网络错误，请检查连接';
                        this.showNotification(errorMessage, 'error');
                        reject(error);
                    }
                });
            });
        }

        showNotification(message, type = 'info') {
            if (typeof GM_notification !== 'undefined') {
                GM_notification({
                    title: 'LINUX DO 授权记录器',
                    text: message,
                    timeout: 3000
                });
            } else {
                // 降级到浏览器通知
                const notification = document.createElement('div');
                notification.style.cssText = `
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    padding: 12px 20px;
                    background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : '#2196F3'};
                    color: white;
                    border-radius: 4px;
                    z-index: 10000;
                    font-family: Arial, sans-serif;
                    font-size: 14px;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
                `;
                notification.textContent = message;
                document.body.appendChild(notification);
                
                setTimeout(() => {
                    if (notification.parentNode) {
                        notification.parentNode.removeChild(notification);
                    }
                }, 3000);
            }
        }

        showAuthRecordsOnPage() {
            this.injectAuthRecordsPanel();
            this.fetchAuthRecordsForPage();
        }

        injectAuthRecordsPanel() {
            const existingPanel = document.getElementById('auth-records-panel');
            if (existingPanel) {
                existingPanel.remove();
            }

            const panel = document.createElement('div');
            panel.id = 'auth-records-panel';
            panel.className = 'bg-white p-6 rounded-lg mb-4 shadow';
            panel.innerHTML = `
                <h2 class="text-xl mb-4 font-bold">授权记录</h2>
                <div class="mb-4 flex flex-wrap gap-2">
                    <button id="auth-records-deduped" class="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded text-sm">
                        去重显示
                    </button>
                    <button id="auth-records-all" class="bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded text-sm">
                        全部显示
                    </button>
                    <button id="auth-records-refresh" class="bg-green-500 hover:bg-green-700 text-white font-bold py-2 px-4 rounded text-sm">
                        刷新
                    </button>
                    <button id="auth-records-export" class="bg-purple-500 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded text-sm">
                        导出
                    </button>
                </div>
                <div id="auth-records-content" class="auth-records-content">
                    <div class="text-gray-500">加载中...</div>
                </div>
                <div id="auth-records-pagination" class="mt-4 flex justify-center items-center gap-2">
                    <!-- 分页控件将在这里动态生成 -->
                </div>
            `;

            const allCards = document.querySelectorAll('.bg-white.p-6.rounded-lg.mb-4.shadow');
            const lastCard = allCards[allCards.length - 1];
            
            if (lastCard) {
                lastCard.parentNode.insertBefore(panel, lastCard.nextSibling);
            } else {
                document.body.appendChild(panel);
            }

            this.currentPageData = {
                all: [],
                deduped: [],
                currentView: 'deduped',
                currentPage: 1,
                itemsPerPage: 10
            };

            this.setupPageEventListeners();
        }

        setupPageEventListeners() {
            const refreshBtn = document.getElementById('auth-records-refresh');
            const exportBtn = document.getElementById('auth-records-export');
            const dedupedBtn = document.getElementById('auth-records-deduped');
            const allBtn = document.getElementById('auth-records-all');

            if (refreshBtn) {
                refreshBtn.addEventListener('click', () => {
                    this.fetchAuthRecordsForPage();
                });
            }

            if (exportBtn) {
                exportBtn.addEventListener('click', () => {
                    this.fetchAuthRecordsForExport();
                });
            }

            if (dedupedBtn) {
                dedupedBtn.addEventListener('click', () => {
                    this.switchView('deduped');
                });
            }

            if (allBtn) {
                allBtn.addEventListener('click', () => {
                    this.switchView('all');
                });
            }
        }

        switchView(viewType) {
            this.currentPageData.currentView = viewType;
            this.currentPageData.currentPage = 1;
            
            const dedupedBtn = document.getElementById('auth-records-deduped');
            const allBtn = document.getElementById('auth-records-all');
            
            if (viewType === 'deduped') {
                dedupedBtn.className = 'bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded text-sm';
                allBtn.className = 'bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded text-sm';
            } else {
                dedupedBtn.className = 'bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded text-sm';
                allBtn.className = 'bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded text-sm';
            }
            
            this.updateDisplay();
        }

        processRecords(records) {
            this.currentPageData.all = records;
            
            const urlMap = new Map();
            records.forEach(record => {
                const url = record.url || '未知';
                if (!urlMap.has(url)) {
                    urlMap.set(url, []);
                }
                urlMap.get(url).push(record);
            });
            
            this.currentPageData.deduped = Array.from(urlMap.entries()).map(([url, recordGroup]) => {
                const latestRecord = recordGroup.reduce((latest, current) => {
                    return new Date(current.update_time) > new Date(latest.update_time) ? current : latest;
                }, recordGroup[0]);
                
                return {
                    ...latestRecord,
                    _authCount: recordGroup.length,
                    _firstAuthTime: Math.min(...recordGroup.map(r => new Date(r.update_time).getTime())),
                    _groupedRecords: recordGroup
                };
            });
        }

        updateDisplay() {
            const data = this.currentPageData.currentView === 'deduped' ? 
                this.currentPageData.deduped : this.currentPageData.all;
            
            const totalPages = Math.ceil(data.length / this.currentPageData.itemsPerPage);
            const startIndex = (this.currentPageData.currentPage - 1) * this.currentPageData.itemsPerPage;
            const endIndex = startIndex + this.currentPageData.itemsPerPage;
            const pageData = data.slice(startIndex, endIndex);
            
            this.displayAuthRecordsOnPage(pageData, this.currentPageData.currentView === 'deduped');
            this.updatePagination(totalPages);
        }

        updatePagination(totalPages) {
            const paginationDiv = document.getElementById('auth-records-pagination');
            
            if (totalPages <= 1) {
                paginationDiv.innerHTML = '';
                return;
            }
            
            let paginationHTML = '';
            
            if (this.currentPageData.currentPage > 1) {
                paginationHTML += `<button class="auth-pagination-btn px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm" data-page="${this.currentPageData.currentPage - 1}">上一页</button>`;
            }
            
            for (let i = 1; i <= totalPages; i++) {
                if (i === this.currentPageData.currentPage) {
                    paginationHTML += `<button class="px-3 py-1 bg-blue-500 text-white rounded text-sm">${i}</button>`;
                } else {
                    paginationHTML += `<button class="auth-pagination-btn px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm" data-page="${i}">${i}</button>`;
                }
            }
            
            if (this.currentPageData.currentPage < totalPages) {
                paginationHTML += `<button class="auth-pagination-btn px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm" data-page="${this.currentPageData.currentPage + 1}">下一页</button>`;
            }
            
            paginationDiv.innerHTML = paginationHTML;
            
            // 绑定事件监听器
            const paginationBtns = paginationDiv.querySelectorAll('.auth-pagination-btn');
            paginationBtns.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const page = parseInt(e.target.dataset.page);
                    this.goToPage(page);
                });
            });
        }

        goToPage(page) {
            this.currentPageData.currentPage = page;
            this.updateDisplay();
        }

        fetchAuthRecordsForPage() {
            const contentDiv = document.getElementById('auth-records-content');
            if (contentDiv) {
                contentDiv.innerHTML = '<div class="text-gray-500">加载中...</div>';
            }

            const url = `${CONFIG.SUPABASE_URL}/rest/v1/${CONFIG.TABLE_NAME}?order=update_time.desc`;
            
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                headers: {
                    'apikey': CONFIG.SUPABASE_KEY,
                    'Authorization': `Bearer ${CONFIG.SUPABASE_KEY}`,
                    'Content-Type': 'application/json'
                },
                onload: (response) => {
                    if (response.status >= 200 && response.status < 300) {
                        const records = JSON.parse(response.responseText);
                        this.processRecords(records);
                        this.updateDisplay();
                    } else {
                        this.showErrorOnPage('获取记录失败: ' + response.responseText);
                        console.error('获取记录失败:', response);
                    }
                },
                onerror: (error) => {
                    this.showErrorOnPage('网络错误，请检查连接');
                    console.error('网络错误:', error);
                }
            });
        }

        fetchAuthRecordsForExport() {
            const url = `${CONFIG.SUPABASE_URL}/rest/v1/${CONFIG.TABLE_NAME}?order=update_time.desc`;
            
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                headers: {
                    'apikey': CONFIG.SUPABASE_KEY,
                    'Authorization': `Bearer ${CONFIG.SUPABASE_KEY}`,
                    'Content-Type': 'application/json'
                },
                onload: (response) => {
                    if (response.status >= 200 && response.status < 300) {
                        const records = JSON.parse(response.responseText);
                        this.exportRecords(records);
                    } else {
                        this.showNotification('获取记录失败: ' + response.responseText, 'error');
                        console.error('获取记录失败:', response);
                    }
                },
                onerror: (error) => {
                    this.showNotification('网络错误，请检查连接', 'error');
                    console.error('网络错误:', error);
                }
            });
        }

        displayAuthRecordsOnPage(records, isDeduped = false) {
            const contentDiv = document.getElementById('auth-records-content');
            if (!contentDiv) return;

            if (records.length === 0) {
                contentDiv.innerHTML = `
                    <div class="text-center py-8 text-gray-500">
                        <div class="text-4xl mb-4">📋</div>
                        <div>暂无授权记录</div>
                    </div>
                `;
                return;
            }

            const recordsHtml = records.map(record => {
                const time = this.formatTime(record.update_time);
                
                if (isDeduped) {
                    const firstAuthTime = this.formatTime(record._firstAuthTime);
                    return `
                        <div class="border border-gray-200 rounded-lg p-4 mb-3 bg-gray-50">
                            <div class="flex justify-between items-start mb-2">
                                <h3 class="font-semibold text-lg">${record.name || '未知系统'}</h3>
                                <span class="text-sm text-gray-500">${time}</span>
                            </div>
                            <div class="text-sm text-gray-600 space-y-1">
                                <div><strong>网站:</strong> ${record.url || '未知'}</div>
                                ${record.description ? `<div><strong>描述:</strong> ${record.description}</div>` : ''}
                                <div><strong>授权次数:</strong> ${record._authCount || 1} 次</div>
                                <div><strong>首次授权:</strong> ${firstAuthTime}</div>
                            </div>
                        </div>
                    `;
                } else {
                    return `
                        <div class="border border-gray-200 rounded-lg p-4 mb-3 bg-gray-50">
                            <div class="flex justify-between items-start mb-2">
                                <h3 class="font-semibold text-lg">${record.name || '未知系统'}</h3>
                                <span class="text-sm text-gray-500">${time}</span>
                            </div>
                            <div class="text-sm text-gray-600 space-y-1">
                                <div><strong>网站:</strong> ${record.url || '未知'}</div>
                                ${record.description ? `<div><strong>描述:</strong> ${record.description}</div>` : ''}
                            </div>
                        </div>
                    `;
                }
            }).join('');

            contentDiv.innerHTML = recordsHtml;
        }

        showErrorOnPage(message) {
            const contentDiv = document.getElementById('auth-records-content');
            if (contentDiv) {
                contentDiv.innerHTML = `
                    <div class="text-center py-4 text-red-500">
                        <div class="mb-2">❌</div>
                        <div>${message}</div>
                    </div>
                `;
            }
        }

        fetchAuthRecords() {
            const url = `${CONFIG.SUPABASE_URL}/rest/v1/${CONFIG.TABLE_NAME}?order=update_time.desc`;
            
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                headers: {
                    'apikey': CONFIG.SUPABASE_KEY,
                    'Authorization': `Bearer ${CONFIG.SUPABASE_KEY}`,
                    'Content-Type': 'application/json'
                },
                onload: (response) => {
                    if (response.status >= 200 && response.status < 300) {
                        const records = JSON.parse(response.responseText);
                        this.displayAuthRecords(records);
                    } else {
                        this.showNotification('获取记录失败: ' + response.responseText, 'error');
                        console.error('获取记录失败:', response);
                    }
                },
                onerror: (error) => {
                    this.showNotification('网络错误，请检查连接', 'error');
                    console.error('网络错误:', error);
                }
            });
        }

        displayAuthRecords(records) {
            // 移除已存在的界面
            const existingPanel = document.getElementById('auth-tracker-panel');
            if (existingPanel) {
                existingPanel.remove();
            }

            // 创建界面
            const panel = document.createElement('div');
            panel.id = 'auth-tracker-panel';
            panel.innerHTML = `
                <div class="auth-tracker-overlay">
                    <div class="auth-tracker-modal">
                        <div class="auth-tracker-header">
                            <h3>授权记录</h3>
                            <button class="auth-tracker-close">&times;</button>
                        </div>
                        <div class="auth-tracker-content">
                            ${records.length === 0 ? this.getEmptyState() : records.map(record => this.createRecordItem(record)).join('')}
                        </div>
                        <div class="auth-tracker-footer">
                            <button class="auth-tracker-refresh">刷新</button>
                            <button class="auth-tracker-export">导出</button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(panel);
            this.setupPanelEventListeners(panel, records);
        }

        createRecordItem(record) {
            const time = this.formatTime(record.update_time);
            return `
                <div class="auth-record-item" data-id="${record.id}">
                    <div class="record-header">
                        <div class="record-title">${record.name || '未知系统'}</div>
                        <div class="record-time">${time}</div>
                    </div>
                    <div class="record-details">
                        <div><strong>网站:</strong> ${record.url || '未知'}</div>
                        ${record.description ? `<div><strong>描述:</strong> ${record.description}</div>` : ''}
                    </div>
                </div>
            `;
        }

        getEmptyState() {
            return `
                <div class="auth-empty-state">
                    <div class="empty-icon">📋</div>
                    <div>暂无授权记录</div>
                </div>
            `;
        }

        setupPanelEventListeners(panel, records) {
            // 关闭按钮
            const closeBtn = panel.querySelector('.auth-tracker-close');
            closeBtn.addEventListener('click', () => {
                panel.remove();
            });

            // 点击遮罩关闭
            const overlay = panel.querySelector('.auth-tracker-overlay');
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    panel.remove();
                }
            });

            // 刷新按钮
            const refreshBtn = panel.querySelector('.auth-tracker-refresh');
            refreshBtn.addEventListener('click', () => {
                panel.remove();
                this.fetchAuthRecords();
            });

            // 导出按钮
            const exportBtn = panel.querySelector('.auth-tracker-export');
            exportBtn.addEventListener('click', () => {
                this.exportRecords(records);
            });
        }

        exportRecords(records) {
            const data = {
                exportTime: new Date().toISOString(),
                totalRecords: records.length,
                records: records
            };

            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `auth-records-${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.showNotification('记录已导出', 'success');
        }

        formatTime(dateString) {
            try {
                // 处理YYYY-MM-DD格式
                const date = new Date(dateString);
                const now = new Date();
                
                // 重置时间为当天开始，便于比较天数
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const recordDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
                
                const diffMs = today - recordDate;
                const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

                if (diffDays === 0) return '今天';
                if (diffDays === 1) return '昨天';
                if (diffDays < 7) return `${diffDays}天前`;
                
                return date.toLocaleDateString('zh-CN');
            } catch (error) {
                return '未知时间';
            }
        }
    }

    // 添加样式
    GM_addStyle(`
        .auth-records-content {
            max-height: 400px;
            overflow-y: auto;
        }
        
        .auth-records-content::-webkit-scrollbar {
            width: 6px;
        }
        
        .auth-records-content::-webkit-scrollbar-track {
            background: #f1f1f1;
            border-radius: 3px;
        }
        
        .auth-records-content::-webkit-scrollbar-thumb {
            background: #c1c1c1;
            border-radius: 3px;
        }
        
        .auth-records-content::-webkit-scrollbar-thumb:hover {
            background: #a1a1a1;
        }
    `);

    // 初始化
    try {
        const tracker = new LinuxDOAuthTracker();
        window.tracker = tracker;
    } catch (error) {
        console.error('LINUX DO 授权记录器初始化错误:', error);
    }

})();