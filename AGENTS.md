# Codex Wallpaper Prism 验证

| 规则 | 由什么拦住 |
|---|---|
| 主界面背景适配必须同时覆盖独立 surface backing 和 main surface，并保留设置透明度 | `npm run test:browser` 的背景颜色与透明度检查 |
| 修改注入时，有运行中的 Codex 调试端口则验证真实主窗口，不能只用模拟页面宣称完成 | `node test/live-codex.mjs`，报告与截图保存于 artifacts |
| 清除聊天上下黑边，保留输入框本身的可读背景 | `npm run test:browser` 和 `node test/live-codex.mjs` 同时检查顶部背景图、底部 ::before 渐变及 ::after 实色底条 |
| 页头适配必须验证资料空间和插件页，覆盖共用吸顶页头的实色伪元素 | `node test/live-page-headers.mjs` 在真实应用切换两个页面，截图并检查页头各层背景 |
| 悬浮设置必须在真实应用中验证开关、拖动、缩放及配置写入 | `node test/live-floating.mjs`，Esc 需兼容 Codex 截获 keydown 的行为 |

不要向头像悬浮窗注入主窗口背景。窗口 URL 筛选后仍需检查实际 app-shell-frame。

本地插件安装还需运行 `npm run test:plugin`；安装后的实际 MCP 路径须用 `node test/installed-plugin.mjs` 验证，不能只检查清单存在。当前 Codex 兼容 MCP 配置使用相对参数和 `cwd: "."`，不依赖未展开的 `${PLUGIN_ROOT}`。Windows 安装器等待激活进程本身，不用 Start-Process -Wait 等待包含常驻服务的进程树。
| 会话消息和 v4 输入框使用统一透明度，均无需单独启用实时模糊 | `node test/live-glass.mjs` 检查真实消息、回复和输入框，截图验证可读性；`node test/live-codex.mjs` 验证全局透明度 |
| 音理主题素材必须真实解码，阅读列居中且最大 860px，装饰不能拦截输入，字体跟随应用设置 | `node test/live-neri.mjs` 检查资源、宽窄屏居中、字体原生值、低透明度边框、聚焦及截图 |
| 自定义侧栏图标原位替换 SVG，18px 统一尺寸与文字对齐，新聊天使用深色底 | `node test/live-sidebar.mjs` 检查真实图标、色值、对齐、项目折叠和点击命中 |
| v4 输入框使用静态星尘底纹和六片装饰；原生工作区条居中连接，下层保留控件交互与底部安全空间 | node test/composer-border.mjs + node test/live-composer.mjs |
| 思考强度滑块须用宿主真实档位、松手才提交、键盘不与菜单冲突、切模型后更新档位并可恢复原生 | `node test/live-effort-slider.mjs` 在真实 Codex 验证拖动、方向键和 Home/End、五/六档模型、重开同步及恢复，结束还原模型与强度 |
| ChatGPT 对话模式从推理强度弹窗读取原生档位与提交动作 | `node test/live-effort-chatgpt.mjs` 在实际 ChatGPT 对话中验证拖动、键盘和重开，结束恢复档位与模式 |
| 推理强度星夜弹窗的四枚素材须解码；动态星轨须支持减少动态效果，面板不使用背景模糊 | `node test/live-effort-chatgpt.mjs` 验证素材、布局和原生按钮命中 |

| 额度双环须以内联SVG同步真实剩余额度，保留原生节点，0%无残点，多实例ID唯一且菜单可用 | `node test/live-quota.mjs` 修改并恢复显示属性，验证进度、聚焦、ID与原生菜单 |

| 波纹须比较实际图案，宽窄屏都需上下镜像一致，故意偏移必须被拒绝 | node test/live-frame.mjs + python test/frame-pixels.py |
| 完整主题不得依赖旧Prism或单独文字特效目录，迁移后旧数据保留 | 独立解压冷启动与test/installed-plugin.mjs；文字特效开关持久化检查 |
| 禁用宿主插件必须停止后台服务并清除所有注入，不得由旧MCP重新拉起；升级保留禁用状态 | node --test test/lifecycle.test.mjs + 实机启用/禁用清理报告 |



| 安装不能新增主题快捷方式；已有入口必须使用原生 Codex 用户目录，并追溯旧 Prism 创建记录清理重复入口 | powershell.exe -NoProfile -ExecutionPolicy Bypass -File test/shortcuts.ps1 |

| 额度归零、原生警示图标或关联 Tooltip 用尽提示须切换专用图标；恢复无跳位，所有 ID 与引用唯一且菜单保持原生 | `node test/quota-exhausted.mjs` 和 `node test/live-quota-exhausted.mjs` 覆盖新版短竖条与圆点、旧版虚线环及用尽提示 |

| 浅色模式须同步正文/侧栏/输入框/菜单及 Shadow DOM 设置，保留字体与静态配色；显式模式优先系统并可切回 | npm run test:appearance + node test/live-appearance.mjs（实机模式切换后恢复） |

| 边缘装饰必须在完整宿主的侧栏/顶栏上可见，不能只隐藏内容检查几何；深浅模式均不拦截输入 | node test/live-frame-visibility.mjs + test/frame-visibility.py；旧层级须被拒绝 |

| 透明度20%–98%跟随主聊天背景、侧栏、两种气泡和输入框；0–40px 模糊由聊天背景和侧栏处理，消息气泡与 v4 输入框无需单独模糊 | node test/live-glass-controls.mjs（真实键盘操作、低中高档、重开及还原）；后台范围与面板一致 |

| 输入框底部原生控制区外壳必须透明，不能覆盖内部模型/语音/发送按钮 | node test/composer-border.mjs + node test/live-composer.mjs 检查长条背景、主按钮颜色和命中 |

| 星轨华框必须使用border-starlight四角及原始横/纵SVG平铺，角饰160–240px且比例统一；菜单文字须留空，头像区域不挖洞以免形成暗边 | node test/frame-starlight.mjs + node test/live-frame.mjs + python test/frame-pixels.py + node test/live-frame-visibility.mjs |
| 流式回复的正文更新不能触发输入框边框、菜单或额度图标的整页扫描 | `node test/long-chat.mjs` 用长对话和持续更新验证 |
| 侧栏会话右键菜单有无「复制」均须显示主题图标；新版无 overlay owner 时按根菜单和会话操作识别 | `node test/live-thread-context-icons.mjs` 实机验证两个项目的图标、快捷键和子菜单 |

| 头像框须保留原图及原生菜单点击，138% 静态叠加不裁切，禁用清除且 React 重建后恢复 | node test/avatar-frame.mjs + node test/live-avatar.mjs（实机菜单及截图） |

| ChatGPT 与 Codex 选中会话仅保留外层胶囊，内层按钮背景透明且不重复指示条 | node test/live-thread-selection.mjs（真实会话切换后恢复，深浅色及两类行结构） |

| 头像外不能用矩形、圆形或柔边遮罩切掉角饰光晕；背景须连续 | node test/live-avatar-background.mjs（实机像素与无遮罩基准相同，放回暗块必须被拒绝） |

| 现有快捷方式必须通过互斥启动器复用现有主进程，不在启动/退出期间重复请求窗口 | powershell.exe -NoProfile -ExecutionPolicy Bypass -File test/shortcuts.ps1 + 实机连续启动后主进程及窗口不增加 |
| 右上角聊天操作与侧栏会话右键菜单仅替换前置图标，保留原生快捷键和二级菜单 | `node test/live-chat-menu-icons.mjs`（在包含全部八项的项目会话运行）和 `node test/live-thread-context-icons.mjs` |
| 动态高亮跟随会话选中、生成和悬停状态，v4 输入框聚焦使用静态光晕 | `node test/live-dynamic-highlight.mjs` + `node test/long-chat.mjs` |
| 用户消息角饰使用原始双 SVG，在 18px 圆角外偏移 8px，不拦截文字或改写玻璃设置 | `node test/live-user-bubble-border.mjs` |
| Dot 发送气泡的 44×34px 角饰贴合 18px 圆角，收发消息均只绘制一层边框 | `node test/live-dot.mjs` 在实机检查两种气泡的素材、尺寸和偏移 |
| Dot 方案 2 头像由原生资料触发器定位，不能依赖主页布局祖先 | `node test/live-dot.mjs --icons-only` 在实机检查侧栏与头像 SVG 解码、原图隐藏和装饰不拦截点击 |
| GPT 回复使用独立星夜素描本蕾丝框和 3px 内书脊光条，保留主题玻璃参数 | `node test/live-user-bubble-border.mjs` 与 `node test/live-user-bubble-border.mjs --chatgpt` |

| 主题直接用静态配色，墙纸入口、媒体层与媒体 API 均移除；空闲时不重复应用外观 | `npm test`、`node test/live-codex.mjs` 和 `node test/live-floating.mjs` |
| 暗色插画预先模糊后铺满窗口，浅色模式关闭，底图不新增实时滤镜 | `npm run test:browser` + `node test/live-codex.mjs` |

| 输入框星盘须匹配原生语音标记和发送结构，保留听写及加载指示 | `node test/composer-border.mjs` 覆盖文案变化与加载态，`node test/live-composer.mjs` 验证真实可见按钮的图标解码和点击命中 |

| 对话导航刻度使用固定尺寸和即时缩放，保留星盘、邻级渐变和原生跳转 | `node test/live-chat-navigator.mjs` 检查刻度无布局动画、命中范围和跳转 |

| 菜单图标样式从注入时标记的槽位生效，避免菜单关系选择器拖慢长对话导航 | `node test/live-thread-context-icons.mjs` 覆盖替换、原生图标与关闭清理；改动导航性能时连续悬停并比较桌面样式计算 |
| 侧边栏与「更多」的八枚星夜图标使用原生前置槽位；弹出菜单按所属触发器识别 | `node test/live-sidebar-more-icons.mjs` 检查实机 SVG 解码、键盘导航和关闭清理 |
