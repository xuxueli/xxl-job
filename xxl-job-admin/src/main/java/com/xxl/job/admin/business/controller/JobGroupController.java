package com.xxl.job.admin.business.controller;

import com.xxl.job.admin.framework.constant.Consts;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.job.admin.business.model.XxlJobRegistry;
import com.xxl.job.admin.framework.util.I18nUtil;
import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.mapper.XxlJobInfoMapper;
import com.xxl.job.admin.business.mapper.XxlJobRegistryMapper;
import com.xxl.job.admin.framework.util.XssUtil;
import com.xxl.job.core.constant.Const;
import com.xxl.job.core.constant.RegistTypeEnum;
import com.xxl.sso.core.annotation.XxlSso;
import com.xxl.tool.core.CollectionTool;
import com.xxl.tool.core.StringTool;
import com.xxl.tool.http.HttpTool;
import com.xxl.tool.response.PageModel;
import com.xxl.tool.response.Response;
import jakarta.annotation.Resource;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.*;
import java.util.regex.Pattern;

/**
 * job group controller
 *
 * @author xuxueli 2016-10-02 20:52:56
 */
@Controller
@RequestMapping("/jobgroup")
public class JobGroupController {

	// same format the admin UI already enforces for accessToken (group.list.ftl: accessTokenValid, length 4~50)
	private static final Pattern ACCESS_TOKEN_PATTERN = Pattern.compile("^[a-z][a-z0-9_]{3,49}$");

	private boolean isAccessTokenInvalid(XxlJobGroup xxlJobGroup) {
		String accessToken = xxlJobGroup.getAccessToken();
		return StringTool.isNotBlank(accessToken) && !ACCESS_TOKEN_PATTERN.matcher(accessToken).matches();
	}

	@Resource
	public XxlJobInfoMapper xxlJobInfoMapper;
	@Resource
	public XxlJobGroupMapper xxlJobGroupMapper;
	@Resource
	private XxlJobRegistryMapper xxlJobRegistryMapper;

	@RequestMapping
	@XxlSso(role = Consts.ADMIN_ROLE)
	public String index(Model model) {
		return "business/group.list";
	}

	@RequestMapping("/pageList")
	@ResponseBody
	@XxlSso(role = Consts.ADMIN_ROLE)
	public Response<PageModel<XxlJobGroup>> pageList(@RequestParam(required = false, defaultValue = "0") int offset,
													 @RequestParam(required = false, defaultValue = "10") int pagesize,
													 String appname,
													 String name) {

		// page query
		List<XxlJobGroup> list = xxlJobGroupMapper.pageList(offset, pagesize, appname, name);
		int list_count = xxlJobGroupMapper.pageListCount(offset, pagesize, appname, name);

		// package result
		PageModel<XxlJobGroup> pageModel = new PageModel<>();
		pageModel.setData(list);
		pageModel.setTotal(list_count);

		return Response.ofSuccess(pageModel);
	}

	@RequestMapping(value = "/insert", method = RequestMethod.POST)
	@ResponseBody
	@XxlSso(role = Consts.ADMIN_ROLE)
	public Response<String> insert(XxlJobGroup xxlJobGroup){

		// valid appname
		if (StringTool.isBlank(xxlJobGroup.getAppname())) {
			return Response.ofFail((I18nUtil.getString("system_please_input")+"AppName") );
		}
		if (xxlJobGroup.getAppname().length()<4 || xxlJobGroup.getAppname().length()>64) {
			return Response.ofFail( "AppName " + I18nUtil.getString("system_length_limit") + "4~64");
		}
		if (XssUtil.hasXss(xxlJobGroup.getAppname())) {
			return Response.ofFail( "AppName"+I18nUtil.getString("system_invalid") );
		}

		// valid title
		if (StringTool.isBlank(xxlJobGroup.getName())) {
			return Response.ofFail((I18nUtil.getString("system_please_input") + I18nUtil.getString("jobgroup_field_title")) );
		}
		if (XssUtil.hasXss(xxlJobGroup.getName())) {
			return Response.ofFail(I18nUtil.getString("jobgroup_field_title") + I18nUtil.getString("system_invalid"));
		}
		// valid accessToken
		if (isAccessTokenInvalid(xxlJobGroup)) {
			return Response.ofFail("AccessToken" + I18nUtil.getString("system_invalid"));
		}

		if (xxlJobGroup.getAddressType() != 0) {

			// valid addressList
			if (StringTool.isBlank(xxlJobGroup.getAddressList())) {
				return Response.ofFail( I18nUtil.getString("jobgroup_field_addressType_limit") );
			}
			if (XssUtil.hasXss(xxlJobGroup.getAddressList())) {
				return Response.ofFail(I18nUtil.getString("jobgroup_field_registryList")+I18nUtil.getString("system_invalid") );
			}

			String[] addresss = xxlJobGroup.getAddressList().split(",");
			for (String item: addresss) {
				if (StringTool.isBlank(item)) {
					return Response.ofFail( I18nUtil.getString("jobgroup_field_registryList_invalid") );
				}
                if (!(HttpTool.isHttp(item) || HttpTool.isHttps(item))) {
                    return Response.ofFail( I18nUtil.getString("jobgroup_field_registryList_invalid")+"[2]" );
                }
			}
		}

		// valid appname duplicate
		if (xxlJobGroupMapper.loadByAppname(xxlJobGroup.getAppname()) != null) {
			return Response.ofFail("AppName "+I18nUtil.getString("system_repeat"));
		}

		// process
		xxlJobGroup.setUpdateTime(new Date());

		int ret = xxlJobGroupMapper.save(xxlJobGroup);
		return (ret>0)?Response.ofSuccess():Response.ofFail();
	}

	@RequestMapping(value = "/update", method = RequestMethod.POST)
	@ResponseBody
	@XxlSso(role = Consts.ADMIN_ROLE)
	public Response<String> update(XxlJobGroup xxlJobGroup){

		// load existing, appname not allowed to change
		XxlJobGroup exists = xxlJobGroupMapper.load(xxlJobGroup.getId());
		if (exists == null) {
			return Response.ofFail(I18nUtil.getString("system_opt_error"));
		}

		// valid title
		if (StringTool.isBlank(xxlJobGroup.getName())) {
			return Response.ofFail((I18nUtil.getString("system_please_input") + I18nUtil.getString("jobgroup_field_title")) );
		}
		if (XssUtil.hasXss(xxlJobGroup.getName())) {
			return Response.ofFail(I18nUtil.getString("jobgroup_field_title") + I18nUtil.getString("system_invalid"));
		}

		// valid accessToken
		if (isAccessTokenInvalid(xxlJobGroup)) {
			return Response.ofFail("AccessToken" + I18nUtil.getString("system_invalid"));
		}

		if (xxlJobGroup.getAddressType() == 0) {
			// 0=自动注册
			List<String> registryList = findRegistryByAppName(xxlJobGroup.getAppname());
			String addressListStr = null;
			if (CollectionTool.isNotEmpty(registryList)) {
				Collections.sort(registryList);
				addressListStr = String.join(",", registryList);
			}
			xxlJobGroup.setAddressList(addressListStr);
		} else {
			// 1=手动录入

			// valid addressList
			if (StringTool.isBlank(xxlJobGroup.getAddressList())) {
				return Response.ofFail( I18nUtil.getString("jobgroup_field_addressType_limit") );
			}
			if (XssUtil.hasXss(xxlJobGroup.getAddressList())) {
				return Response.ofFail(I18nUtil.getString("jobgroup_field_registryList")+I18nUtil.getString("system_invalid") );
			}

			String[] addresss = xxlJobGroup.getAddressList().split(",");
			for (String item: addresss) {
				if (StringTool.isBlank(item)) {
					return Response.ofFail(I18nUtil.getString("jobgroup_field_registryList_invalid") );
				}
                if (!(HttpTool.isHttp(item) || HttpTool.isHttps(item))) {
                    return Response.ofFail( I18nUtil.getString("jobgroup_field_registryList_invalid")+"[2]" );
                }
			}
		}

		// process
		xxlJobGroup.setUpdateTime(new Date());

		int ret = xxlJobGroupMapper.update(xxlJobGroup);
		return (ret>0)?Response.ofSuccess():Response.ofFail();
	}

	private List<String> findRegistryByAppName(String appnameParam){
		HashMap<String, List<String>> appAddressMap = new HashMap<>();
		List<XxlJobRegistry> list = xxlJobRegistryMapper.findAll(Const.DEAD_TIMEOUT, new Date());
		if (CollectionTool.isNotEmpty(list)) {
			for (XxlJobRegistry item: list) {
				if (!RegistTypeEnum.EXECUTOR.name().equals(item.getRegistryGroup())) {
					continue;
				}

				String appname = item.getRegistryKey();
                List<String> registryList = appAddressMap.computeIfAbsent(appname, k -> new ArrayList<>());

                if (!registryList.contains(item.getRegistryValue())) {
					registryList.add(item.getRegistryValue());
				}
			}
		}
		return appAddressMap.get(appnameParam);
	}

	@RequestMapping(value = "/delete", method = RequestMethod.POST)
	@ResponseBody
	@XxlSso(role = Consts.ADMIN_ROLE)
	public Response<String> delete(@RequestParam("ids[]") List<Integer> ids){

		// parse id
		if (CollectionTool.isEmpty(ids) || ids.size()!=1) {
			return Response.ofFail(I18nUtil.getString("system_please_choose") + I18nUtil.getString("system_one") + I18nUtil.getString("system_data"));
		}
		int id = ids.get(0);

        // valid repeat operation
        XxlJobGroup xxlJobGroup = xxlJobGroupMapper.load(id);
        if (xxlJobGroup == null) {
            return Response.ofSuccess();
        }

		// whether exists job
		int count = xxlJobInfoMapper.pageListCount(0, 10, id, -1,  null, null, null);
		if (count > 0) {
			return Response.ofFail( I18nUtil.getString("jobgroup_del_limit_0") );
		}

        // whether only exists one group
		List<XxlJobGroup> allList = xxlJobGroupMapper.findAll();
		if (allList.size() == 1) {
			return Response.ofFail( I18nUtil.getString("jobgroup_del_limit_1") );
		}

        // remove group
		int ret = xxlJobGroupMapper.remove(id);
        // remove registry-data
        xxlJobRegistryMapper.removeByRegistryGroupAndKey(RegistTypeEnum.EXECUTOR.name(), xxlJobGroup.getAppname());
		return (ret>0)?Response.ofSuccess():Response.ofFail();
	}

	@RequestMapping("/loadById")
	@ResponseBody
	//@XxlSso(role = Consts.ADMIN_ROLE)		// open to default user, support show registry nodes
	public Response<XxlJobGroup> loadById(@RequestParam("id") int id){
		XxlJobGroup jobGroup = xxlJobGroupMapper.load(id);
		return jobGroup!=null?Response.ofSuccess(jobGroup):Response.ofFail();
	}

}
